package com.azw.lifeplan

import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.annotation.RequiresApi
import androidx.core.app.NotificationCompat
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.abs

class AppListenerService : Service() {

  companion object {
    const val EXTRA_RESULT_CODE = "resultCode"
    const val EXTRA_RESULT_DATA = "resultData"
    const val EXTRA_PACKAGE_NAME = "packageName"

    private const val CHANNEL_ID = "app_listener"
    private const val NOTIFICATION_ID = 9941
    private const val SAMPLE_RATE = 44100
    private const val CHANNELS = 2
    private const val BIT_RATE = 128000
    private const val SOUND_THRESHOLD = 64
    private const val SILENCE_STOP_FRAMES = SAMPLE_RATE * 3
    private const val NO_AUDIO_WARNING_FRAMES = SAMPLE_RATE * 10L

    @Volatile var isListening = false
    @Volatile var isRecording = false
    @Volatile var listenedPackage: String? = null
    @Volatile var appName: String? = null
    @Volatile var message: String? = null

    fun recordingsDir(context: Context): File {
      val dir = File(context.filesDir, "app_recordings")
      if (!dir.exists()) dir.mkdirs()
      return dir
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private var projection: MediaProjection? = null
  private var audioRecord: AudioRecord? = null
  private var captureThread: Thread? = null
  @Volatile private var running = false

  private val projectionCallback = object : MediaProjection.Callback() {
    override fun onStop() {
      message = "Android ended audio capture (screen locked or sharing stopped). Turn Listen on again."
      stopSelf()
    }
  }

  override fun onCreate() {
    super.onCreate()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CHANNEL_ID, "App listener", NotificationManager.IMPORTANCE_LOW)
      )
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || intent == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      startForeground(
        NOTIFICATION_ID,
        buildNotification("Listening…"),
        ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION,
      )
      if (captureThread == null) startCapture(intent)
    } catch (e: Exception) {
      message = "Could not start listening: ${e.message}"
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    release()
    isListening = false
    isRecording = false
    AppListenerModule.emitUpdate()
    super.onDestroy()
  }

  @RequiresApi(Build.VERSION_CODES.Q)
  @SuppressLint("MissingPermission")
  private fun startCapture(intent: Intent) {
    val target = intent.getStringExtra(EXTRA_PACKAGE_NAME) ?: error("No app selected")
    val info = packageManager.getApplicationInfo(target, 0)
    val label = packageManager.getApplicationLabel(info).toString()
    listenedPackage = target
    appName = label
    message = null

    @Suppress("DEPRECATION")
    val data: Intent = intent.getParcelableExtra(EXTRA_RESULT_DATA) ?: error("Capture permission missing")
    val manager = getSystemService(MediaProjectionManager::class.java)
    val mediaProjection =
      manager.getMediaProjection(intent.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED), data)
        ?: error("Capture permission missing")
    projection = mediaProjection
    mediaProjection.registerCallback(projectionCallback, mainHandler)

    val config = AudioPlaybackCaptureConfiguration.Builder(mediaProjection)
      .addMatchingUid(info.uid)
      .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
      .addMatchingUsage(AudioAttributes.USAGE_GAME)
      .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
      .build()
    val minSize = AudioRecord.getMinBufferSize(
      SAMPLE_RATE, AudioFormat.CHANNEL_IN_STEREO, AudioFormat.ENCODING_PCM_16BIT
    )
    val record = AudioRecord.Builder()
      .setAudioFormat(
        AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
          .setSampleRate(SAMPLE_RATE)
          .setChannelMask(AudioFormat.CHANNEL_IN_STEREO)
          .build()
      )
      .setBufferSizeInBytes(maxOf(minSize * 4, SAMPLE_RATE * CHANNELS * 2))
      .setAudioPlaybackCaptureConfig(config)
      .build()
    audioRecord = record
    record.startRecording()
    check(record.recordingState == AudioRecord.RECORDSTATE_RECORDING) { "Audio capture did not start" }

    recordingsDir(this).listFiles { f -> f.name.endsWith(".part") }?.forEach { it.delete() }
    running = true
    isListening = true
    captureThread = Thread({ captureLoop(record, label) }, "app-listener").also { it.start() }
    AppListenerModule.emitUpdate()
  }

  private fun captureLoop(record: AudioRecord, label: String) {
    val buffer = ShortArray(SAMPLE_RATE / 10 * CHANNELS)
    var clip: AacClipRecorder? = null
    var partFile: File? = null
    var silentFrames = 0
    var armedFrames = 0L
    var heardSound = false

    fun write(from: Int, until: Int) {
      if (until <= from) return
      val bytes = ByteArray((until - from) * CHANNELS * 2)
      var out = 0
      for (i in from * CHANNELS until until * CHANNELS) {
        val value = buffer[i].toInt()
        bytes[out++] = (value and 0xFF).toByte()
        bytes[out++] = ((value shr 8) and 0xFF).toByte()
      }
      clip?.writePcm(bytes, bytes.size)
    }

    fun finishClip() {
      val recorder = clip ?: return
      val file = partFile ?: return
      clip = null
      partFile = null
      recorder.finish()
      file.renameTo(File(file.parentFile, file.name.removeSuffix(".part")))
      isRecording = false
      updateNotification("Listening to $label…")
      AppListenerModule.emitUpdate()
    }

    try {
      updateNotification("Listening to $label…")
      while (running) {
        val read = record.read(buffer, 0, buffer.size)
        if (read < 0) {
          if (!running) break
          error("Audio capture failed ($read)")
        }
        val frames = read / CHANNELS
        var start = 0
        for (i in 0 until frames) {
          val loud = abs(buffer[i * CHANNELS].toInt()) > SOUND_THRESHOLD ||
            abs(buffer[i * CHANNELS + 1].toInt()) > SOUND_THRESHOLD
          if (loud) {
            silentFrames = 0
            if (clip == null) {
              val file = newPartFile(label)
              clip = AacClipRecorder(file, SAMPLE_RATE, CHANNELS, BIT_RATE)
              partFile = file
              start = i
              heardSound = true
              message = null
              isRecording = true
              updateNotification("Recording $label…")
              AppListenerModule.emitUpdate()
            }
          } else if (clip != null) {
            silentFrames += 1
            if (silentFrames >= SILENCE_STOP_FRAMES) {
              write(start, i + 1)
              finishClip()
              silentFrames = 0
            }
          }
        }
        if (clip != null) write(start, frames)

        if (!heardSound && armedFrames < NO_AUDIO_WARNING_FRAMES) {
          armedFrames += frames
          if (armedFrames >= NO_AUDIO_WARNING_FRAMES) {
            message = "No sound captured from $label yet. If it is playing right now, it blocks audio capture or the audio is DRM protected, so it cannot be recorded."
            updateNotification("No sound captured from $label yet")
            AppListenerModule.emitUpdate()
          }
        }
      }
    } catch (e: Exception) {
      message = "Listening stopped: ${e.message}"
      mainHandler.post { stopSelf() }
    } finally {
      try {
        finishClip()
      } catch (e: Exception) {
        message = "The last recording could not be saved: ${e.message}"
      }
    }
  }

  private fun release() {
    running = false
    val record = audioRecord
    try {
      record?.stop()
    } catch (e: IllegalStateException) {
      message = message ?: "Audio capture had already stopped."
    }
    captureThread?.join(3000)
    captureThread = null
    record?.release()
    audioRecord = null
    projection?.let {
      it.unregisterCallback(projectionCallback)
      it.stop()
    }
    projection = null
  }

  private fun newPartFile(label: String): File {
    val safeName = label.replace(Regex("[^\\p{L}\\p{N} .-]"), "").trim().take(40).ifEmpty { "App" }
    val timestamp = SimpleDateFormat("yyyy-MM-dd_HH-mm-ss-SSS", Locale.US).format(Date())
    return File(recordingsDir(this), "${safeName}_$timestamp.m4a.part")
  }

  private fun buildNotification(text: String): Notification =
    NotificationCompat.Builder(this, CHANNEL_ID)
      .setContentTitle("App Listener")
      .setContentText(text)
      .setSmallIcon(android.R.drawable.ic_btn_speak_now)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setOngoing(true)
      .build()

  private fun updateNotification(text: String) {
    if (!running) return
    getSystemService(NotificationManager::class.java).notify(NOTIFICATION_ID, buildNotification(text))
  }
}
