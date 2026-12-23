package com.workflow.device.ui.main

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Snackbar
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import com.workflow.device.R
import com.workflow.device.domain.attendance.Greeting
import com.workflow.device.domain.attendance.PunchStatus
import com.workflow.device.domain.system.AppPermission

data class SnackbarItem(
    val text: String,
    val tone: Tone,
    val request: PermissionRequest? = null,
)

@Composable
fun snackbarItems(message: KioskMessage): List<SnackbarItem> = when (message) {
    is KioskMessage.PermissionsMissing -> message.requests.map { SnackbarItem(permissionText(it), message.tone, it) }
    is KioskMessage.Recognised -> {
        val name = firstName(message.employeeName)
        listOf(SnackbarItem(messageText(message), message.tone)) +
            message.greetings.map { SnackbarItem(greetingText(it, name), message.tone) }
    }
    else -> listOf(SnackbarItem(messageText(message), message.tone))
}

@Composable
fun MessageSnackbar(
    item: SnackbarItem,
    onPermissionAction: (PermissionRequest) -> Unit,
    modifier: Modifier = Modifier,
) {
    val request = item.request
    ToneSnackbar(
        text = item.text,
        tone = item.tone,
        modifier = modifier,
        action = request?.let {
            {
                TextButton(onClick = { onPermissionAction(it) }) {
                    Text(
                        stringResource(R.string.action_allow),
                        color = item.tone.contentColor(),
                        maxLines = 1,
                        softWrap = false,
                    )
                }
            }
        },
    )
}

@Composable
private fun ToneSnackbar(
    text: String,
    tone: Tone,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
) {
    Snackbar(
        modifier = modifier,
        shape = CircleShape,
        containerColor = tone.color(),
        contentColor = tone.contentColor(),
        actionContentColor = tone.contentColor(),
        action = action,
    ) {
        Text(
            text = text,
            modifier = Modifier.fillMaxWidth(),
            fontWeight = FontWeight.Bold,
            textAlign = if (action == null) TextAlign.Center else TextAlign.Start,
            maxLines = 1,
            softWrap = false,
            overflow = TextOverflow.Clip,
        )
    }
}

@Composable
private fun greetingText(greeting: Greeting, name: String): String = stringResource(
    when (greeting) {
        Greeting.BIRTHDAY -> R.string.message_birthday
        Greeting.WOMENS_DAY -> R.string.message_womens_day
        Greeting.MENS_DAY -> R.string.message_mens_day
    },
    name,
)

@Composable
private fun permissionText(request: PermissionRequest): String =
    stringResource(R.string.message_permission_missing, permissionName(request.permission))

@Composable
private fun messageText(message: KioskMessage): String = when (message) {
    is KioskMessage.PermissionsMissing -> permissionText(message.requests.first())
    KioskMessage.CameraFailed -> stringResource(R.string.message_camera_failed)
    KioskMessage.ScanPairingCode -> stringResource(R.string.message_scan_pairing_code)
    KioskMessage.Pairing -> stringResource(R.string.message_pairing)
    is KioskMessage.PairingEnded -> stringResource(R.string.message_pairing_ended)
    is KioskMessage.Paired -> stringResource(R.string.message_paired, message.deviceName)
    KioskMessage.InvalidQr -> stringResource(R.string.message_invalid_qr)
    KioskMessage.OtherDeviceQr -> stringResource(R.string.message_other_device_qr)
    is KioskMessage.PairingRefused -> message.reason.trimEnd().removeSuffix(".")
    KioskMessage.ServerUnreachable -> stringResource(R.string.message_server_unreachable)
    KioskMessage.WaitingForGps -> stringResource(R.string.message_waiting_for_gps)
    is KioskMessage.OutsideLockedArea -> stringResource(R.string.message_outside_locked_area, message.distanceMeters)
    is KioskMessage.Ready -> stringResource(R.string.message_ready)
    is KioskMessage.Recognised -> stringResource(
        if (message.status == PunchStatus.IN) R.string.message_checked_in else R.string.message_checked_out,
        firstName(message.employeeName),
    )
    is KioskMessage.AlreadyRecorded -> stringResource(R.string.message_already_recorded, firstName(message.employeeName))
    KioskMessage.NotRecognised -> stringResource(R.string.message_not_recognised)
    KioskMessage.NotLive -> stringResource(R.string.message_not_live)
}

@Composable
private fun permissionName(permission: AppPermission): String = stringResource(
    when (permission) {
        AppPermission.CAMERA -> R.string.permission_camera
        AppPermission.PRECISE_LOCATION -> R.string.permission_location
        AppPermission.AUTO_RESET -> R.string.permission_auto_reset
        AppPermission.LOCATION_SERVICE -> R.string.permission_location_service
        AppPermission.HOME -> R.string.permission_home
    },
)

private fun firstName(name: String): String = name.trim().split(WHITESPACE).first()

private val WHITESPACE = Regex("\\s+")
