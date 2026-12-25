package com.workflow.device.ui.main

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.runtime.remember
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
import com.workflow.device.domain.face.LightingIssue
import com.workflow.device.domain.system.AppPermission

data class SnackbarItem(
    val text: String,
    val tone: Tone,
    val request: PermissionRequest? = null,
    val card: EmployeeBadge? = null,
    val confirm: Boolean = false,
)

data class EmployeeBadge(
    val name: String,
    val designation: String?,
    val avatar: String?,
)

@Composable
fun snackbarItems(message: KioskMessage): List<SnackbarItem> = when (message) {
    is KioskMessage.PermissionsMissing -> message.requests.map { SnackbarItem(permissionText(it), message.tone, it) }
    is KioskMessage.Recognised -> {
        val name = firstName(message.employeeName)
        listOf(SnackbarItem(message.employeeName, message.tone, card = EmployeeBadge(message.employeeName, message.designation, message.avatar))) +
            message.greetings.map { SnackbarItem(greetingText(it, name), message.tone) } +
            SnackbarItem(messageText(message), message.tone)
    }
    is KioskMessage.Suggested -> listOf(
        SnackbarItem(
            message.suggestion.employeeName,
            message.tone,
            card = EmployeeBadge(message.suggestion.employeeName, message.suggestion.designation, message.suggestion.avatar),
            confirm = true,
        ),
        SnackbarItem(stringResource(R.string.message_setup_confirm), message.tone),
    )
    else -> listOf(SnackbarItem(messageText(message), message.tone))
}

@Composable
fun MessageSnackbar(
    item: SnackbarItem,
    onPermissionAction: (PermissionRequest) -> Unit,
    onConfirm: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val card = item.card
    if (card != null) {
        Snackbar(
            modifier = modifier,
            shape = CircleShape,
            containerColor = item.tone.color(),
            contentColor = item.tone.contentColor(),
            actionContentColor = item.tone.contentColor(),
            action = if (item.confirm) {
                {
                    TextButton(onClick = onConfirm) {
                        Text(
                            stringResource(R.string.action_confirm),
                            color = item.tone.contentColor(),
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            } else {
                null
            },
        ) {
            EmployeeCard(card)
        }
        return
    }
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
private fun EmployeeCard(card: EmployeeBadge) {
    val avatar = remember(card.avatar) { card.avatar?.let { BitmapFactory.decodeFile(it) }?.asImageBitmap() }
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.width(AVATAR_SIZE).height(AVATAR_SLOT), contentAlignment = Alignment.Center) {
            if (avatar != null) {
                Image(
                    bitmap = avatar,
                    contentDescription = null,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.requiredSize(AVATAR_SIZE).clip(CircleShape),
                )
            } else {
                Box(Modifier.requiredSize(AVATAR_SIZE).clip(CircleShape).background(AVATAR_PLACEHOLDER))
            }
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = card.name,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Clip,
            )
            card.designation?.let {
                Text(
                    text = it,
                    fontWeight = FontWeight.Bold,
                    fontSize = 11.sp,
                    modifier = Modifier.alpha(DESIGNATION_ALPHA),
                    maxLines = 1,
                    softWrap = false,
                    overflow = TextOverflow.Clip,
                )
            }
        }
    }
}

private val AVATAR_SIZE = 44.dp
private val AVATAR_SLOT = 36.dp
private val AVATAR_PLACEHOLDER = androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.12f)
private const val DESIGNATION_ALPHA = 0.7f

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
        if (message.status == PunchStatus.IN) R.string.message_clocked_in else R.string.message_clocked_out,
    )
    is KioskMessage.AlreadyRecorded -> stringResource(R.string.message_already_recorded, firstName(message.employeeName))
    KioskMessage.NotRecognised -> stringResource(R.string.message_not_recognised)
    KioskMessage.NotLive -> stringResource(R.string.message_not_live)
    is KioskMessage.Suggested -> stringResource(R.string.message_setup_confirm)
    KioskMessage.SetupTurn -> stringResource(R.string.message_setup_turn)
    KioskMessage.SetupFaceLost -> stringResource(R.string.message_setup_face_lost)
    KioskMessage.SetupFailed -> stringResource(R.string.message_setup_failed)
    is KioskMessage.Lighting -> stringResource(
        when (message.issue) {
            LightingIssue.LIGHT_INTO_CAMERA -> R.string.message_light_into_camera
            LightingIssue.BACKLIGHT -> R.string.message_light_backlight
            LightingIssue.TOO_DARK -> R.string.message_light_too_dark
            LightingIssue.GLARE -> R.string.message_light_glare
            LightingIssue.UNEVEN -> R.string.message_light_uneven
            LightingIssue.BLUR -> R.string.message_light_blur
        },
    )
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
