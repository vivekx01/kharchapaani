package io.github.vivekx01.kharchapaani

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

data class Record(val collection: String, val id: String, val json: String)

data class QueuedSms(val id: Long, val text: String, val at: Long)

/** App data as JSON records, plus bank messages waiting to be processed. */
class Database private constructor(context: Context) :
    SQLiteOpenHelper(context, "kharchapaani.db", null, VERSION) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            "CREATE TABLE records (collection TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, " +
                "PRIMARY KEY (collection, id)) WITHOUT ROWID",
        )
        db.execSQL(
            "CREATE TABLE sms_queue (id INTEGER PRIMARY KEY AUTOINCREMENT, body TEXT NOT NULL, received_at INTEGER NOT NULL)",
        )
    }

    // Add a step for each future version. Never drop user data here.
    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    fun load(): List<Record> =
        readableDatabase.rawQuery("SELECT collection, id, json FROM records", null).use { c ->
            buildList { while (c.moveToNext()) add(Record(c.getString(0), c.getString(1), c.getString(2))) }
        }

    /** All or nothing: a crash part-way leaves the previous data intact. */
    fun apply(puts: List<Record>, deletes: List<Pair<String, String>>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            for ((collection, id) in deletes) {
                db.delete("records", "collection = ? AND id = ?", arrayOf(collection, id))
            }
            for (r in puts) {
                val values = ContentValues().apply {
                    put("collection", r.collection)
                    put("id", r.id)
                    put("json", r.json)
                }
                db.insertWithOnConflict("records", null, values, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun enqueueSms(text: String, at: Long) {
        val values = ContentValues().apply {
            put("body", text)
            put("received_at", at)
        }
        writableDatabase.insertOrThrow("sms_queue", null, values)
    }

    fun queuedSms(): List<QueuedSms> =
        readableDatabase.rawQuery("SELECT id, body, received_at FROM sms_queue ORDER BY id", null).use { c ->
            buildList { while (c.moveToNext()) add(QueuedSms(c.getLong(0), c.getString(1), c.getLong(2))) }
        }

    fun deleteSms(ids: List<Long>) {
        for (id in ids) writableDatabase.delete("sms_queue", "id = ?", arrayOf(id.toString()))
    }

    fun clearSms() {
        writableDatabase.delete("sms_queue", null, null)
    }

    companion object {
        private const val VERSION = 1

        @Volatile private var instance: Database? = null

        fun get(context: Context): Database =
            instance ?: synchronized(this) {
                instance ?: Database(context.applicationContext).also { instance = it }
            }
    }
}
