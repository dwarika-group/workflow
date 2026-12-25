package com.workflow.device.ui.main

import com.workflow.device.domain.attendance.Greeting
import com.workflow.device.domain.attendance.PunchStatus
import com.workflow.device.domain.face.LightingIssue
import com.workflow.device.domain.system.AppPermission

sealed interface KioskMessage {
    val tone: Tone

    data class PermissionsMissing(val requests: List<PermissionRequest>) : KioskMessage {
        override val tone = Tone.ERROR
    }

    data object CameraFailed : KioskMessage {
        override val tone = Tone.ERROR
    }

    data object ScanPairingCode : KioskMessage {
        override val tone = Tone.INFO
    }

    data object Pairing : KioskMessage {
        override val tone = Tone.INFO
    }

    data class PairingEnded(val reason: String) : KioskMessage {
        override val tone = Tone.WARNING
    }

    data class Paired(val deviceName: String) : KioskMessage {
        override val tone = Tone.SUCCESS
    }

    data object InvalidQr : KioskMessage {
        override val tone = Tone.ERROR
    }

    data object OtherDeviceQr : KioskMessage {
        override val tone = Tone.ERROR
    }

    data class PairingRefused(val reason: String) : KioskMessage {
        override val tone = Tone.ERROR
    }

    data object ServerUnreachable : KioskMessage {
        override val tone = Tone.ERROR
    }

    data object WaitingForGps : KioskMessage {
        override val tone = Tone.WARNING
    }

    data class OutsideLockedArea(val distanceMeters: Int, val radiusMeters: Int) : KioskMessage {
        override val tone = Tone.ERROR
    }

    data class Ready(val deviceName: String) : KioskMessage {
        override val tone = Tone.INFO
    }

    data class Recognised(
        val employeeName: String,
        val status: PunchStatus,
        val gender: String? = null,
        val greetings: List<Greeting> = emptyList(),
        val designation: String? = null,
        val avatar: String? = null,
    ) : KioskMessage {
        override val tone = Tone.SUCCESS
    }

    data class AlreadyRecorded(val employeeName: String) : KioskMessage {
        override val tone = Tone.WARNING
    }

    data object NotRecognised : KioskMessage {
        override val tone = Tone.ERROR
    }

    data object NotLive : KioskMessage {
        override val tone = Tone.ERROR
    }

    data class Suggested(val suggestion: Suggestion) : KioskMessage {
        override val tone = Tone.INFO
    }

    data object SetupTurn : KioskMessage {
        override val tone = Tone.INFO
    }

    data object SetupFaceLost : KioskMessage {
        override val tone = Tone.ERROR
    }

    data object SetupFailed : KioskMessage {
        override val tone = Tone.ERROR
    }

    data class Lighting(val issue: LightingIssue) : KioskMessage {
        override val tone = Tone.ERROR
    }
}

data class Suggestion(
    val employeeId: String,
    val employeeName: String,
    val designation: String?,
    val avatar: String?,
    val birthDate: String?,
    val gender: String?,
)

data class PermissionRequest(val permission: AppPermission, val action: PermissionAction)

enum class PermissionAction {
    GRANT,
    OPEN_SETTINGS,
    TURN_OFF_AUTO_RESET,
    ALLOW_DO_NOT_DISTURB,
    TURN_ON_LOCATION,
    SET_HOME,
}
