package com.azw.lifeplan

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.media.MediaMetadataRetriever
import android.media.projection.MediaProjectionConfig
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.util.Base64
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.ByteArrayOutputStream
import java.io.File

class AppListenerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  companion object {
    private const val CAPTURE_REQUEST = 9942
    private const val ICON_SIZE = 96
    private val FILE_NAME = Regex("^(.*)_\\d{4}-\\d{2}-\\d{2}_\\d{2}-\\d{2}-\\d{2}-\\d{3}\\.m4a$")

    @Volatile private var instance: AppListenerModule? = null

    fun emitUpdate() {
      instance?.reactApplicationContext
        ?.takeIf { it.hasActiveReactInstance() }
        ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        ?.emit("AppListenerUpdate", null)
    }
  }

  private var pendingStart: Promise? = null
  private var pendingPackage: String? = null

  private val activityListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != CAPTURE_REQUEST) return
      val promise = pendingStart ?: return
      val target = pendingPackage
      pendingStart = null
      pendingPackage = null
      if (resultCode != Activity.RESULT_OK || data == null) {
        promise.reject("capture_denied", "Audio capture permission was not granted.")
        return
      }
      try {
        val intent = Intent(reactApplicationContext, AppListenerService::class.java).apply {
          putExtra(AppListenerService.EXTRA_RESULT_CODE, resultCode)
          putExtra(AppListenerService.EXTRA_RESULT_DATA, data)
          putExtra(AppListenerService.EXTRA_PACKAGE_NAME, target)
        }
        ContextCompat.startForegroundService(reactApplicationContext, intent)
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("start_listening_error", e.message, e)
      }
    }
  }

  init {
    instance = this
    reactContext.addActivityEventListener(activityListener)
  }

  override fun getName(): String = "AppListenerModule"

  @ReactMethod
  fun getState(promise: Promise) {
    val map = Arguments.createMap().apply {
      putBoolean("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
      putBoolean("isListening", AppListenerService.isListening)
      putBoolean("isRecording", AppListenerService.isRecording)
      putString("packageName", AppListenerService.listenedPackage)
      putString("appName", AppListenerService.appName)
      putString("message", AppListenerService.message)
    }
    promise.resolve(map)
  }

  @ReactMethod
  fun listApps(promise: Promise) {
    Thread {
      try {
        val packageManager = reactApplicationContext.packageManager
        val launcher = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        val result = Arguments.createArray()
        packageManager.queryIntentActivities(launcher, 0)
          .map { it.activityInfo.applicationInfo }
          .distinctBy { it.packageName }
          .filter { it.packageName != reactApplicationContext.packageName }
          .map { it to packageManager.getApplicationLabel(it).toString() }
          .sortedBy { it.second.lowercase() }
          .forEach { (info, label) ->
            result.pushMap(Arguments.createMap().apply {
              putString("packageName", info.packageName)
              putString("appName", label)
              putString("icon", toDataUri(packageManager.getApplicationIcon(info)))
            })
          }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("list_apps_error", e.message, e)
      }
    }.start()
  }

  @ReactMethod
  fun startListening(targetPackage: String, promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
      promise.reject("unsupported", "App Listener needs Android 10 or later.")
      return
    }
    if (AppListenerService.isListening) {
      promise.resolve(null)
      return
    }
    val activity = reactApplicationContext.currentActivity
    if (activity == null || pendingStart != null) {
      promise.reject("start_listening_error", "Listening is already starting or the app is not in front.")
      return
    }
    pendingStart = promise
    pendingPackage = targetPackage
    try {
      val manager = activity.getSystemService(MediaProjectionManager::class.java)
      val request =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
          manager.createScreenCaptureIntent(MediaProjectionConfig.createConfigForDefaultDisplay())
        } else {
          manager.createScreenCaptureIntent()
        }
      activity.startActivityForResult(request, CAPTURE_REQUEST)
    } catch (e: Exception) {
      pendingStart = null
      pendingPackage = null
      promise.reject("start_listening_error", e.message, e)
    }
  }

  @ReactMethod
  fun stopListening(promise: Promise) {
    reactApplicationContext.stopService(Intent(reactApplicationContext, AppListenerService::class.java))
    promise.resolve(null)
  }

  @ReactMethod
  fun listRecordings(promise: Promise) {
    Thread {
      val retriever = MediaMetadataRetriever()
      try {
        val files = AppListenerService.recordingsDir(reactApplicationContext)
          .listFiles { f -> f.isFile && f.name.endsWith(".m4a") } ?: emptyArray()
        val result = Arguments.createArray()
        files.sortedByDescending { it.lastModified() }.forEach { file ->
          val durationMs = try {
            retriever.setDataSource(file.absolutePath)
            retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
          } catch (e: Exception) {
            0L
          }
          result.pushMap(Arguments.createMap().apply {
            putString("fileName", file.name)
            putString("path", file.absolutePath)
            putString("appName", FILE_NAME.find(file.name)?.groupValues?.get(1) ?: file.name)
            putDouble("createdAtMillis", file.lastModified().toDouble())
            putDouble("durationSeconds", durationMs / 1000.0)
          })
        }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("list_recordings_error", e.message, e)
      } finally {
        retriever.release()
      }
    }.start()
  }

  @ReactMethod
  fun deleteRecording(fileName: String, promise: Promise) {
    val file = File(AppListenerService.recordingsDir(reactApplicationContext), File(fileName).name)
    if (file.exists() && !file.delete()) {
      promise.reject("delete_recording_error", "Could not delete the recording.")
      return
    }
    promise.resolve(null)
  }

  private fun toDataUri(drawable: Drawable): String {
    val bitmap = Bitmap.createBitmap(ICON_SIZE, ICON_SIZE, Bitmap.Config.ARGB_8888)
    drawable.setBounds(0, 0, ICON_SIZE, ICON_SIZE)
    drawable.draw(Canvas(bitmap))
    val output = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
    bitmap.recycle()
    return "data:image/png;base64," + Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
  }
}
