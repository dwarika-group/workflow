package com.workflow.device.data.system

import com.workflow.device.domain.system.KioskView
import com.workflow.device.domain.system.KioskViewSink
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class KioskViewState @Inject constructor() : KioskViewSink {
    private val mutable = MutableStateFlow(KioskView())
    val view: StateFlow<KioskView> = mutable.asStateFlow()

    override fun publish(view: KioskView) {
        mutable.value = view
    }
}
