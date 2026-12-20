package com.kandhacovering

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.StatFs
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.system.ErrnoException
import android.system.OsConstants
import android.util.Base64
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.kandhacovering.nativespec.NativeKandhaSpec
import java.io.FileOutputStream
import java.io.IOException
import java.security.KeyStore
import java.security.MessageDigest
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import org.json.JSONObject

/**
 * Native services for Kandha Covering:
 *  - storage statistics (StatFs)
 *  - saving files through the Android Storage Access Framework (ACTION_CREATE_DOCUMENT)
 *  - opening / sharing a saved document
 *  - Android Keystore backed installation registration
 *  - small non-billing preferences (bill-number sequence etc.)
 *
 * This module never deletes the app cache or any file other than a document it
 * itself just failed to write completely.
 */
class KandhaNativeModule(private val ctx: ReactApplicationContext) :
    NativeKandhaSpec(ctx), ActivityEventListener {

  companion object {
    private const val REQ_CREATE_DOC = 47011
    private const val PREFS = "kandha_covering_prefs"
    private const val SECURE_PREFS = "kandha_covering_registration"
    private const val KEY_ALIAS = "kandha_covering_installation_key"
    private const val KEY_INSTALL = "installation_record"
    private const val KEY_ACTIVATION = "activation_record"
    private const val GCM_TAG_BITS = 128
    /** extra head-room required on top of the file size before starting a save */
    private const val SAVE_MARGIN_BYTES = 5L * 1024 * 1024
  }

  private var pendingPromise: Promise? = null
  private var pendingBytes: ByteArray? = null

  init {
    ctx.addActivityEventListener(this)
  }

  override fun invalidate() {
    ctx.removeActivityEventListener(this)
    pendingPromise?.reject("CANCELLED", "The app was closed before the file was saved.")
    pendingPromise = null
    pendingBytes = null
    super.invalidate()
  }

  // ------------------------------------------------------------------ storage

  private fun statFree(): Pair<Long, Long> {
    val stat = StatFs(ctx.filesDir.absolutePath)
    return Pair(stat.availableBytes, stat.totalBytes)
  }

  override fun getStorageInfo(promise: Promise) {
    try {
      val (free, total) = statFree()
      val map = Arguments.createMap()
      map.putDouble("freeBytes", free.toDouble())
      map.putDouble("totalBytes", total.toDouble())
      promise.resolve(map)
    } catch (e: Exception) {
      promise.reject("STORAGE_INFO_FAILED", e.message ?: "Unable to read storage information", e)
    }
  }

  // ------------------------------------------------------------------ SAF save

  override fun saveDocument(fileName: String, mimeType: String, base64Data: String, promise: Promise) {
    val activity = ctx.currentActivity
    if (activity == null) {
      promise.reject("NO_ACTIVITY", "The app is not in the foreground.")
      return
    }
    if (pendingPromise != null) {
      promise.reject("BUSY", "Another save is already in progress.")
      return
    }
    val bytes: ByteArray =
        try {
          Base64.decode(base64Data, Base64.DEFAULT)
        } catch (e: IllegalArgumentException) {
          promise.reject("WRITE_FAILED", "The Excel data was invalid.", e)
          return
        }
    try {
      val (free, _) = statFree()
      if (free < bytes.size + SAVE_MARGIN_BYTES) {
        promise.reject("ENOSPC", "Not enough free storage to save the Excel file.")
        return
      }
    } catch (_: Exception) {
      // could not read storage stats; continue and let the write itself decide
    }

    val intent =
        Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
          addCategory(Intent.CATEGORY_OPENABLE)
          type = mimeType
          putExtra(Intent.EXTRA_TITLE, fileName)
        }
    pendingPromise = promise
    pendingBytes = bytes
    try {
      activity.startActivityForResult(intent, REQ_CREATE_DOC)
    } catch (e: ActivityNotFoundException) {
      pendingPromise = null
      pendingBytes = null
      promise.reject("NO_PICKER", "No file manager is available to save the file.", e)
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQ_CREATE_DOC) return
    val promise = pendingPromise ?: return
    val bytes = pendingBytes ?: ByteArray(0)
    pendingPromise = null
    pendingBytes = null

    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) {
      promise.reject("CANCELLED", "Saving was cancelled.")
      return
    }
    Thread {
          try {
            writeBytes(uri, bytes)
            val size = querySize(uri)
            if (size >= 0 && size != 0L && size < bytes.size) {
              throw IOException("Only $size of ${bytes.size} bytes were saved.")
            }
            val map = Arguments.createMap()
            map.putString("uri", uri.toString())
            val name = queryDisplayName(uri) ?: "Kandha_Covering_Sales.xlsx"
            map.putString("displayName", name)
            map.putString("location", describeLocation(uri, name))
            map.putDouble("sizeBytes", size.toDouble())
            map.putDouble("writtenBytes", bytes.size.toDouble())
            promise.resolve(map)
          } catch (e: Exception) {
            // Remove the incomplete document we just created so no corrupt file is left behind.
            try {
              DocumentsContract.deleteDocument(ctx.contentResolver, uri)
            } catch (_: Exception) {}
            val code = if (isNoSpace(e)) "ENOSPC" else "WRITE_FAILED"
            promise.reject(code, e.message ?: "Writing the file failed.", e)
          }
        }
        .start()
  }

  override fun onNewIntent(intent: Intent) {}

  private fun writeBytes(uri: Uri, bytes: ByteArray) {
    val pfd =
        ctx.contentResolver.openFileDescriptor(uri, "wt")
            ?: throw IOException("Unable to open the selected location for writing.")
    pfd.use { fd ->
      FileOutputStream(fd.fileDescriptor).use { out ->
        out.write(bytes)
        out.flush()
        try {
          out.fd.sync()
        } catch (_: Exception) {
          // some document providers (e.g. cloud) do not support fsync
        }
      }
    }
  }

  private fun isNoSpace(e: Throwable?): Boolean {
    var t = e
    while (t != null) {
      if (t is ErrnoException && t.errno == OsConstants.ENOSPC) return true
      val msg = t.message ?: ""
      if (msg.contains("ENOSPC") || msg.contains("No space left", ignoreCase = true)) return true
      t = t.cause
    }
    return false
  }

  private fun querySize(uri: Uri): Long {
    return try {
      ctx.contentResolver.query(uri, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { c ->
        if (c.moveToFirst() && !c.isNull(0)) c.getLong(0) else -1L
      } ?: -1L
    } catch (_: Exception) {
      -1L
    }
  }

  private fun queryDisplayName(uri: Uri): String? {
    return try {
      ctx.contentResolver
          .query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
          ?.use { c -> if (c.moveToFirst() && !c.isNull(0)) c.getString(0) else null }
    } catch (_: Exception) {
      null
    }
  }

  private fun describeLocation(uri: Uri, name: String): String {
    return try {
      val docId = DocumentsContract.getDocumentId(uri)
      when (uri.authority) {
        "com.android.externalstorage.documents" -> {
          val parts = docId.split(":", limit = 2)
          val volume = if (parts[0].equals("primary", true)) "Internal storage" else "SD card"
          val path = if (parts.size > 1) parts[1] else name
          "$volume/$path"
        }
        "com.android.providers.downloads.documents" -> "Downloads/$name"
        else -> "${uri.authority}/$name"
      }
    } catch (_: Exception) {
      name
    }
  }

  override fun getDocumentSize(uri: String, promise: Promise) {
    try {
      val parsed = Uri.parse(uri)
      // Opening for read proves the document still exists and is readable.
      ctx.contentResolver.openFileDescriptor(parsed, "r")?.use { fd ->
        val statSize = fd.statSize
        val size = if (statSize >= 0) statSize else querySize(parsed)
        promise.resolve(size.toDouble())
        return
      }
      promise.reject("NOT_FOUND", "The exported file could not be opened.")
    } catch (e: Exception) {
      promise.reject("NOT_FOUND", e.message ?: "The exported file could not be opened.", e)
    }
  }

  override fun openDocument(uri: String, mimeType: String, promise: Promise) {
    val activity = ctx.currentActivity
    try {
      val intent =
          Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(Uri.parse(uri), mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            if (activity == null) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
      (activity ?: ctx).startActivity(intent)
      promise.resolve(true)
    } catch (e: ActivityNotFoundException) {
      promise.reject("NO_APP", "No app is installed that can open Excel files.", e)
    } catch (e: Exception) {
      promise.reject("OPEN_FAILED", e.message ?: "Unable to open the file.", e)
    }
  }

  override fun shareDocument(uri: String, mimeType: String, promise: Promise) {
    val activity = ctx.currentActivity
    try {
      val send =
          Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, Uri.parse(uri))
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
      val chooser =
          Intent.createChooser(send, "Share sales Excel file").apply {
            if (activity == null) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          }
      (activity ?: ctx).startActivity(chooser)
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("SHARE_FAILED", e.message ?: "Unable to share the file.", e)
    }
  }

  // ------------------------------------------------------------------ registration

  private fun securePrefs() = ctx.getSharedPreferences(SECURE_PREFS, Context.MODE_PRIVATE)

  /**
   * A one-way, app-scoped device code. On Android 8+ ANDROID_ID is unique per
   * (device, user, app signing key) and changes on factory reset. The raw value
   * never leaves this method.
   */
  private fun computeRequestCode(): String {
    val androidId =
        Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ANDROID_ID) ?: "no-android-id"
    val digest =
        MessageDigest.getInstance("SHA-256")
            .digest("KandhaCovering|v1|${ctx.packageName}|$androidId".toByteArray(Charsets.UTF_8))
    val hex = digest.take(8).joinToString("") { "%02X".format(it) }
    return hex.chunked(4).joinToString("-")
  }

  private fun getKey(create: Boolean): SecretKey? {
    val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (ks.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry)?.let {
      return it.secretKey
    }
    if (!create) return null
    val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    gen.init(
        KeyGenParameterSpec.Builder(
                KEY_ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build())
    return gen.generateKey()
  }

  private fun encrypt(key: SecretKey, plain: String): String {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, key)
    val ct = cipher.doFinal(plain.toByteArray(Charsets.UTF_8))
    return Base64.encodeToString(cipher.iv, Base64.NO_WRAP) + ":" +
        Base64.encodeToString(ct, Base64.NO_WRAP)
  }

  private fun decrypt(key: SecretKey, stored: String): String? {
    return try {
      val parts = stored.split(":")
      if (parts.size != 2) return null
      val iv = Base64.decode(parts[0], Base64.NO_WRAP)
      val ct = Base64.decode(parts[1], Base64.NO_WRAP)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(GCM_TAG_BITS, iv))
      String(cipher.doFinal(ct), Charsets.UTF_8)
    } catch (_: Exception) {
      null
    }
  }

  override fun getDeviceBinding(promise: Promise) {
    try {
      val prefs = securePrefs()
      val requestCode = computeRequestCode()
      val result = Arguments.createMap()
      result.putString("requestCode", requestCode)
      result.putString("activationCode", "")
      result.putString("storedRequestCode", "")

      val installEnc = prefs.getString(KEY_INSTALL, null)
      if (installEnc == null) {
        // First launch of this installation: create the Keystore key and a random installation id.
        val key = getKey(true)!!
        val record =
            JSONObject()
                .put("installationId", UUID.randomUUID().toString())
                .put("requestCode", requestCode)
                .put("createdAt", System.currentTimeMillis())
        prefs.edit().putString(KEY_INSTALL, encrypt(key, record.toString())).remove(KEY_ACTIVATION).commit()
        result.putString("recordState", "UNREGISTERED")
        promise.resolve(result)
        return
      }

      val key = getKey(false)
      val installJson = key?.let { decrypt(it, installEnc) }
      if (installJson == null) {
        // Encrypted data exists but this device's Keystore cannot decrypt it:
        // the data was copied/restored from another device.
        result.putString("recordState", "UNREADABLE")
        promise.resolve(result)
        return
      }
      val install = JSONObject(installJson)
      val installRequestCode = install.optString("requestCode")
      if (installRequestCode != requestCode) {
        result.putString("recordState", "DEVICE_CHANGED")
        result.putString("storedRequestCode", installRequestCode)
        promise.resolve(result)
        return
      }

      val actEnc = prefs.getString(KEY_ACTIVATION, null)
      if (actEnc == null) {
        result.putString("recordState", "UNREGISTERED")
        promise.resolve(result)
        return
      }
      val actJson = decrypt(key, actEnc)
      if (actJson == null) {
        result.putString("recordState", "UNREADABLE")
        promise.resolve(result)
        return
      }
      val act = JSONObject(actJson)
      if (act.optString("installationId") != install.optString("installationId")) {
        result.putString("recordState", "UNREADABLE")
        promise.resolve(result)
        return
      }
      result.putString("recordState", "ACTIVATED")
      result.putString("activationCode", act.optString("activationCode"))
      result.putString("storedRequestCode", act.optString("requestCode"))
      promise.resolve(result)
    } catch (e: Exception) {
      promise.reject("REGISTRATION_FAILED", e.message ?: "Unable to read registration.", e)
    }
  }

  override fun saveActivation(activationCode: String, requestCode: String, promise: Promise) {
    try {
      if (requestCode != computeRequestCode()) {
        promise.reject("DEVICE_MISMATCH", "This activation code is for another device.")
        return
      }
      val prefs = securePrefs()
      val key = getKey(false)
      val installJson = prefs.getString(KEY_INSTALL, null)?.let { enc -> key?.let { decrypt(it, enc) } }
      if (key == null || installJson == null) {
        promise.reject("NO_INSTALLATION", "Installation record is missing. Restart the app.")
        return
      }
      val install = JSONObject(installJson)
      val record =
          JSONObject()
              .put("installationId", install.optString("installationId"))
              .put("requestCode", requestCode)
              .put("activationCode", activationCode)
              .put("activatedAt", System.currentTimeMillis())
      prefs.edit().putString(KEY_ACTIVATION, encrypt(key, record.toString())).commit()
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("REGISTRATION_FAILED", e.message ?: "Unable to save registration.", e)
    }
  }

  /**
   * Deletes only this app's registration record and Keystore key. A new
   * activation code valid for THIS device is still required afterwards.
   */
  override fun resetRegistration(promise: Promise) {
    try {
      securePrefs().edit().remove(KEY_INSTALL).remove(KEY_ACTIVATION).commit()
      try {
        KeyStore.getInstance("AndroidKeyStore").apply { load(null) }.deleteEntry(KEY_ALIAS)
      } catch (_: Exception) {}
      promise.resolve(true)
    } catch (e: Exception) {
      promise.reject("REGISTRATION_FAILED", e.message ?: "Unable to reset registration.", e)
    }
  }

  // ------------------------------------------------------------------ bills database (SQLite)

  private fun db() = BillsDatabase.get(ctx)

  private fun rejectDb(promise: Promise, e: Exception) {
    val code =
        if (e is android.database.sqlite.SQLiteFullException || isNoSpace(e)) "ENOSPC" else "DB_FAILED"
    promise.reject(code, e.message ?: "Database error", e)
  }

  override fun dbLoadBills(promise: Promise) {
    try {
      promise.resolve(db().allBillsJson())
    } catch (e: Exception) {
      rejectDb(promise, e)
    }
  }

  override fun dbInsertBill(billJson: String, promise: Promise) {
    try {
      db().insertBill(billJson)
      promise.resolve(true)
    } catch (e: Exception) {
      rejectDb(promise, e)
    }
  }

  override fun dbDeleteBills(idsJson: String, promise: Promise) {
    try {
      promise.resolve(db().deleteBills(idsJson).toDouble())
    } catch (e: Exception) {
      rejectDb(promise, e)
    }
  }

  override fun dbMarkExported(idsJson: String, exportedAt: Double, promise: Promise) {
    try {
      promise.resolve(db().markExported(idsJson, exportedAt.toLong()).toDouble())
    } catch (e: Exception) {
      rejectDb(promise, e)
    }
  }

  override fun dbGetInfo(promise: Promise) {
    try {
      val file = ctx.getDatabasePath(BillsDatabase.DB_NAME)
      var size = if (file.exists()) file.length() else 0L
      // include SQLite side files (journal / WAL) in the reported size
      listOf("-journal", "-wal", "-shm").forEach { s ->
        val f = java.io.File(file.path + s)
        if (f.exists()) size += f.length()
      }
      val map = Arguments.createMap()
      map.putDouble("sizeBytes", size.toDouble())
      map.putDouble("billCount", db().billCount().toDouble())
      promise.resolve(map)
    } catch (e: Exception) {
      rejectDb(promise, e)
    }
  }

  // ------------------------------------------------------------------ preferences

  override fun getPreference(key: String, promise: Promise) {
    promise.resolve(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(key, null))
  }

  override fun setPreference(key: String, value: String, promise: Promise) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(key, value).apply()
    promise.resolve(true)
  }
}
