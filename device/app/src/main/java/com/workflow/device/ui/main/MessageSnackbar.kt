package com.workflow.device.ui.main

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.workflow.device.R
import com.workflow.device.domain.attendance.Greeting
import com.workflow.device.domain.attendance.PunchStatus
import com.workflow.device.domain.face.LightingIssue
import com.workflow.device.domain.system.AppPermission
import com.workflow.device.ui.theme.Graphite
import com.workflow.device.ui.theme.Hairline
import com.workflow.device.ui.theme.Ink
import com.workflow.device.ui.theme.InkMuted
import com.workflow.device.ui.theme.White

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
    val request = item.request
    val action: (@Composable () -> Unit)? = when {
        card != null && item.confirm -> {
            { PillButton(stringResource(R.string.action_confirm), item.tone, onConfirm) }
        }
        request != null -> {
            { PillButton(stringResource(R.string.action_allow), item.tone) { onPermissionAction(request) } }
        }
        else -> null
    }
    Pill(modifier = modifier, action = action, leading = card != null) {
        if (card != null) {
            Avatar(card)
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = card.name,
                    color = Ink,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    lineHeight = 20.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                card.designation?.let {
                    Text(
                        text = it,
                        color = InkMuted,
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        lineHeight = 16.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        } else {
            Text(
                text = item.text,
                modifier = Modifier.weight(1f),
                textAlign = if (action == null) TextAlign.Center else TextAlign.Start,
                color = item.tone.color(),
                fontWeight = FontWeight.SemiBold,
                fontSize = 16.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun Pill(
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
    leading: Boolean = false,
    content: @Composable RowScope.() -> Unit,
) {
    Row(
        modifier = modifier
            .widthIn(max = PILL_MAX_WIDTH)
            .fillMaxWidth()
            .heightIn(min = PILL_HEIGHT)
            .clip(CircleShape)
            .background(Graphite)
            .border(1.dp, Hairline, CircleShape)
            .padding(start = if (leading) PILL_INSET else PILL_TEXT_END, end = if (action == null) PILL_TEXT_END else PILL_INSET),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        content()
        action?.invoke()
    }
}

@Composable
private fun Avatar(card: EmployeeBadge) {
    val avatar = remember(card.avatar) { card.avatar?.let { BitmapFactory.decodeFile(it) }?.asImageBitmap() }
    Box(
        modifier = Modifier
            .size(AVATAR_SIZE)
            .clip(CircleShape)
            .background(AVATAR_PLACEHOLDER),
    ) {
        if (avatar != null) {
            Image(
                bitmap = avatar,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
            )
        }
    }
}

@Composable
private fun PillButton(text: String, tone: Tone, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .height(BUTTON_HEIGHT)
            .clip(CircleShape)
            .background(tone.color())
            .clickable(onClick = onClick)
            .padding(horizontal = 20.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            color = tone.contentColor(),
            fontWeight = FontWeight.Bold,
            fontSize = 15.sp,
            maxLines = 1,
            softWrap = false,
        )
    }
}

private val PILL_HEIGHT = 60.dp
private val PILL_MAX_WIDTH = 560.dp
private val PILL_INSET = 8.dp
private val PILL_TEXT_END = 24.dp
private val AVATAR_SIZE = 40.dp
private val BUTTON_HEIGHT = 44.dp
private val AVATAR_PLACEHOLDER = White.copy(alpha = 0.12f)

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
        AppPermission.DO_NOT_DISTURB -> R.string.permission_do_not_disturb
        AppPermission.LOCATION_SERVICE -> R.string.permission_location_service
        AppPermission.HOME -> R.string.permission_home
    },
)

private fun firstName(name: String): String = name.trim().split(WHITESPACE).first()

private val WHITESPACE = Regex("\\s+")
