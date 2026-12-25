package com.workflow.device.data.log

import android.util.Log
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

object AppLog {
    private const val TAG = "Device"
    private const val DEBUG = "Debug"
    private const val ERROR = "Error"
    private val TIME = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss")
    private val SELF = AppLog::class.java.name
    private val GENERATED = setOf("invoke", "invokeSuspend", "run", "onReceive", "call")

    fun info(message: String) {
        Log.i(TAG, line(DEBUG, message))
    }

    fun warn(message: String, error: Throwable? = null) {
        Log.w(TAG, line(ERROR, if (error == null) message else "$message (${error.javaClass.simpleName}: ${error.message})"))
    }

    fun error(message: String, error: Throwable? = null) {
        Log.e(TAG, line(ERROR, message), error)
    }

    private fun line(level: String, message: String): String =
        "${LocalDateTime.now().format(TIME)} @ $level -> ${scope()}: $message"

    private fun scope(): String {
        val frame = Throwable().stackTrace.firstOrNull { it.className != SELF } ?: return "unknown()"
        val parts = frame.className.substringAfterLast('.').split('$').filter { it.isNotEmpty() }
        val owner = parts.firstOrNull() ?: "unknown"
        val method = frame.methodName.substringBefore('$')
        val name = when {
            method.isNotEmpty() && method !in GENERATED -> method
            else -> parts.drop(1).firstOrNull { it.first().isLetter() && !it.startsWith("ExternalSynthetic") }
        }
        return if (name == null) "$owner()" else "$owner.$name()"
    }
}
