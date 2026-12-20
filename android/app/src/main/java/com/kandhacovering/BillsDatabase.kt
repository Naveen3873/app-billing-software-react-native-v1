package com.kandhacovering

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

/**
 * Permanent on-device storage for bills (Android's built-in SQLite).
 *
 * The file lives in the app's private storage (/data/data/com.kandhacovering/databases).
 * It survives the app being closed or killed and phone restarts. It is removed only when
 * the user deletes bills / removes exported records in the app, or uninstalls the app,
 * or uses "Clear storage" in Android settings.
 *
 * Every write runs in a transaction, so a bill is either fully saved or not saved at all.
 */
class BillsDatabase(context: Context) :
    SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

  companion object {
    const val DB_NAME = "kandha_covering_bills.db"
    private const val DB_VERSION = 1

    @Volatile private var instance: BillsDatabase? = null

    fun get(context: Context): BillsDatabase =
        instance
            ?: synchronized(this) {
              instance ?: BillsDatabase(context.applicationContext).also { instance = it }
            }
  }

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL(
        """
        CREATE TABLE bills (
          id TEXT PRIMARY KEY NOT NULL,
          bill_no TEXT NOT NULL,
          created_at INTEGER NOT NULL,
          date_key TEXT NOT NULL,
          total_amount REAL NOT NULL,
          exported_at INTEGER,
          items_json TEXT NOT NULL
        )
        """
            .trimIndent())
    db.execSQL("CREATE INDEX idx_bills_date ON bills(date_key)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    // Future schema changes go here. Never drop the bills table.
  }

  fun allBillsJson(): String {
    val out = JSONArray()
    readableDatabase
        .rawQuery(
            "SELECT id, bill_no, created_at, date_key, total_amount, exported_at, items_json FROM bills ORDER BY created_at DESC",
            null)
        .use { c ->
          while (c.moveToNext()) {
            val o = JSONObject()
            o.put("id", c.getString(0))
            o.put("billNo", c.getString(1))
            o.put("createdAt", c.getLong(2))
            o.put("dateKey", c.getString(3))
            o.put("totalAmount", c.getDouble(4))
            if (!c.isNull(5)) o.put("exportedAt", c.getLong(5))
            o.put("items", JSONArray(c.getString(6)))
            out.put(o)
          }
        }
    return out.toString()
  }

  fun insertBill(json: String) {
    val o = JSONObject(json)
    val values =
        ContentValues().apply {
          put("id", o.getString("id"))
          put("bill_no", o.getString("billNo"))
          put("created_at", o.getLong("createdAt"))
          put("date_key", o.getString("dateKey"))
          put("total_amount", o.getDouble("totalAmount"))
          put("items_json", o.getJSONArray("items").toString())
        }
    val db = writableDatabase
    db.beginTransaction()
    try {
      db.insertOrThrow("bills", null, values)
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun deleteBills(idsJson: String): Int {
    val ids = JSONArray(idsJson)
    val db = writableDatabase
    var n = 0
    db.beginTransaction()
    try {
      for (i in 0 until ids.length()) {
        n += db.delete("bills", "id = ?", arrayOf(ids.getString(i)))
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    return n
  }

  fun markExported(idsJson: String, exportedAt: Long): Int {
    val ids = JSONArray(idsJson)
    val db = writableDatabase
    val values = ContentValues().apply { put("exported_at", exportedAt) }
    var n = 0
    db.beginTransaction()
    try {
      for (i in 0 until ids.length()) {
        n += db.update("bills", values, "id = ?", arrayOf(ids.getString(i)))
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
    return n
  }

  fun billCount(): Long =
      readableDatabase.rawQuery("SELECT COUNT(*) FROM bills", null).use { c ->
        if (c.moveToFirst()) c.getLong(0) else 0L
      }
}
