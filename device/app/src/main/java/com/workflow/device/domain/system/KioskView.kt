package com.workflow.device.domain.system

enum class KioskWidget {
    CLOCK,
    CAMERA,
    SCREENSAVER,
}

data class KioskView(
    val widget: KioskWidget = KioskWidget.CLOCK,
    val faces: List<String> = emptyList(),
)

interface KioskViewSink {
    fun publish(view: KioskView)
}
