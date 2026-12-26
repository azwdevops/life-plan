package com.azw.lifeplan

import android.media.MediaMetadataRetriever
import android.media.MediaRecorder
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File

class TuneRecorderModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  private var recorder: MediaRecorder? = null
  private var currentFile: File? = null

  override fun getName(): String = "TuneRecorderModule"

  private fun tunesDir(): File {
    val dir = File(reactApplicationContext.filesDir, "tunes")
    if (!dir.exists()) dir.mkdirs()
    return dir
  }

  private fun releaseQuietly() {
    try {
      recorder?.release()
    } catch (e: Exception) {
    }
    recorder = null
  }

  @ReactMethod
  fun start(promise: Promise) {
    try {
      if (recorder != null) {
        promise.reject("already_recording", "A tune is already being recorded.")
        return
      }
      if (SoundRecorderService.isListening) {
        promise.reject("night_listener_active", "Turn off Night Listener before recording a tune.")
        return
      }
      val file = File(tunesDir(), "tune_${System.currentTimeMillis()}.m4a")
      val next =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) MediaRecorder(reactApplicationContext)
        else @Suppress("DEPRECATION") MediaRecorder()
      try {
        next.setAudioSource(MediaRecorder.AudioSource.MIC)
        next.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        next.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        next.setAudioEncodingBitRate(128000)
        next.setAudioSamplingRate(44100)
        next.setOutputFile(file.absolutePath)
        next.prepare()
        next.start()
      } catch (e: Exception) {
        try {
          next.release()
        } catch (ignored: Exception) {
        }
        file.delete()
        throw e
      }
      recorder = next
      currentFile = file
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("tune_start_error", e.message, e)
    }
  }

  @ReactMethod
  fun pause(promise: Promise) {
    try {
      recorder?.pause()
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("tune_pause_error", e.message, e)
    }
  }

  @ReactMethod
  fun resume(promise: Promise) {
    try {
      recorder?.resume()
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("tune_resume_error", e.message, e)
    }
  }

  @ReactMethod
  fun stop(promise: Promise) {
    val active = recorder
    val file = currentFile
    if (active == null || file == null) {
      promise.reject("not_recording", "No tune is being recorded.")
      return
    }
    recorder = null
    currentFile = null
    try {
      active.stop()
    } catch (e: Exception) {
      try {
        active.release()
      } catch (ignored: Exception) {
      }
      file.delete()
      promise.reject("tune_too_short", "That recording was too short to keep.", e)
      return
    }
    try {
      active.release()
    } catch (e: Exception) {
    }
    var durationSeconds = 0.0
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(file.absolutePath)
      val durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
      durationSeconds = (durationMs?.toLongOrNull() ?: 0L) / 1000.0
    } catch (e: Exception) {
    } finally {
      retriever.release()
    }
    val map = Arguments.createMap().apply {
      putString("fileName", file.name)
      putString("path", file.absolutePath)
      putDouble("createdAtMillis", file.lastModified().toDouble())
      putDouble("durationSeconds", durationSeconds)
    }
    promise.resolve(map)
  }

  @ReactMethod
  fun getAmplitude(promise: Promise) {
    try {
      promise.resolve(recorder?.maxAmplitude ?: 0)
    } catch (e: Exception) {
      promise.resolve(0)
    }
  }

  @ReactMethod
  fun cancel(promise: Promise) {
    val file = currentFile
    try {
      recorder?.stop()
    } catch (e: Exception) {
    }
    releaseQuietly()
    recorder = null
    currentFile = null
    file?.delete()
    promise.resolve(null)
  }

  @ReactMethod
  fun deleteTune(fileName: String, promise: Promise) {
    try {
      val file = File(tunesDir(), File(fileName).name)
      if (file.exists()) file.delete()
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("delete_tune_error", e.message, e)
    }
  }

  override fun invalidate() {
    super.invalidate()
    try {
      recorder?.stop()
    } catch (e: Exception) {
    }
    releaseQuietly()
    currentFile = null
  }
}
