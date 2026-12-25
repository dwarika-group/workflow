import type { ReactNode } from 'react';
import { Box, CircularProgress, InputAdornment, TextField, Typography } from '@mui/material';
import VolumeDownIcon from '@mui/icons-material/RemoveTwoTone';
import VolumeUpIcon from '@mui/icons-material/AddTwoTone';
import RingIcon from '@mui/icons-material/NotificationsActiveTwoTone';
import VibrateIcon from '@mui/icons-material/VibrationTwoTone';
import SilentIcon from '@mui/icons-material/NotificationsOffTwoTone';
import { EmployeeAvatar, FieldRow, TooltipButton } from 'components';
import { useProtectedFile } from 'hooks/useProtectedFile';
import type { Employee } from 'providers/EmployeeProvider';
import { APP_SPACING } from 'config/theme';
import {
    formatBattery,
    formatBatteryHealth,
    formatCharging,
    formatClockOffset,
    formatDeviceTime,
    formatHeading,
    formatLocation,
    formatNetwork,
    formatNetworkSpeed,
    formatSpace,
    formatSystem,
    formatTemperature,
    formatThermal,
    formatTilt,
    formatUptime,
    formatVolume,
    formatWidget,
    RINGER_NAMES,
    formatRinger,
    nextRingerMode,
    type DeviceRingerMode,
    type DeviceVitals,
    type DeviceVolumeDirection,
} from 'features/attendance/devices/deviceVitals';

interface DeviceDialogVitalsProps {
    vitals: DeviceVitals | null;
    faces: Employee[];
    changingVolume: boolean;
    onVolume: (direction: DeviceVolumeDirection) => void;
    changingRinger: boolean;
    ringerError: string | null;
    onRinger: (mode: DeviceRingerMode) => void;
}

const RINGER_ICONS: Record<DeviceRingerMode, typeof RingIcon> = {
    RING: RingIcon,
    VIBRATE: VibrateIcon,
    SILENT: SilentIcon,
};

interface VitalFieldProps {
    label: string;
    value: string;
    end?: ReactNode;
    error?: string | null;
    hint?: string;
}

function VitalField({ label, value, end, error, hint }: VitalFieldProps) {
    return (
        <TextField
            fullWidth
            disabled
            label={label}
            value={value}
            error={!!error}
            helperText={error || hint}
            slotProps={end ? { input: { endAdornment: end } } : undefined}
        />
    );
}

function FaceRow({ employee }: { employee: Employee }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
            <EmployeeAvatar
                employeeId={employee.id}
                src={useProtectedFile(employee.avatar_url)}
                sx={{
                    width: 34,
                    height: 34,
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    flexShrink: 0,
                }}
            />
            <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" noWrap>
                    {employee.name}
                </Typography>
                {employee.designation && (
                    <Typography variant="caption" color="text.secondary" noWrap component="p">
                        {employee.designation}
                    </Typography>
                )}
            </Box>
        </Box>
    );
}

export function DeviceDialogVitals({
    vitals,
    faces,
    changingVolume,
    onVolume,
    changingRinger,
    ringerError,
    onRinger,
}: DeviceDialogVitalsProps) {
    if (!vitals) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
                <CircularProgress size={32} />
            </Box>
        );
    }

    const volumeButtons = (
        <InputAdornment position="end" sx={{ mr: -0.6 }}>
            <TooltipButton
                label="Volume down"
                disabled={changingVolume || vitals.volume_percent === 0}
                onClick={() => onVolume('DOWN')}
            >
                <VolumeDownIcon fontSize="inherit" />
            </TooltipButton>
            <TooltipButton
                label="Volume up"
                disabled={changingVolume || vitals.volume_percent === 100}
                onClick={() => onVolume('UP')}
            >
                <VolumeUpIcon fontSize="inherit" />
            </TooltipButton>
        </InputAdornment>
    );

    const nextMode = nextRingerMode(vitals.ringer_mode);
    const NextModeIcon = RINGER_ICONS[nextMode];
    const soundButton = (
        <InputAdornment position="end" sx={{ mr: -0.6 }}>
            <TooltipButton
                label={`Switch to ${RINGER_NAMES[nextMode]}`}
                disabled={changingRinger || !vitals.ringer_control}
                onClick={() => onRinger(nextMode)}
            >
                <NextModeIcon fontSize="inherit" />
            </TooltipButton>
        </InputAdornment>
    );

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: APP_SPACING }}>
            <FieldRow>
                <VitalField label="Battery" value={formatBattery(vitals)} />
                <VitalField label="Charging" value={formatCharging(vitals)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Temperature" value={formatTemperature(vitals)} />
                <VitalField label="Health" value={formatBatteryHealth(vitals)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Volume" value={formatVolume(vitals)} end={volumeButtons} />
                <VitalField
                    label="Sound"
                    value={formatRinger(vitals)}
                    end={soundButton}
                    error={ringerError}
                    hint={vitals.ringer_control === false ? 'Allow Do Not Disturb on the device.' : undefined}
                />
            </FieldRow>
            <FieldRow>
                <VitalField label="Angle" value={formatTilt(vitals)} />
                <VitalField label="Direction" value={formatHeading(vitals)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Widget" value={formatWidget(vitals)} />
                <VitalField label="Clock" value={formatDeviceTime(vitals)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Sync" value={formatClockOffset(vitals)} />
                <VitalField label="Queue" value={String(vitals.queued_punches)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Network" value={formatNetwork(vitals)} />
                <VitalField label="Speed" value={formatNetworkSpeed(vitals)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Address" value={vitals.network_ip ?? '—'} />
                <VitalField label="Location" value={formatLocation(vitals)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Temperature" value={formatThermal(vitals)} />
                <VitalField label="Uptime" value={formatUptime(vitals.uptime)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="Memory" value={formatSpace(vitals.memory_free, vitals.memory_total)} />
                <VitalField label="Storage" value={formatSpace(vitals.storage_free, vitals.storage_total)} />
            </FieldRow>
            <FieldRow>
                <VitalField label="System" value={formatSystem(vitals)} />
                <VitalField label="Device" value={vitals.app_version ?? '—'} />
            </FieldRow>
            {vitals.widget === 'CAMERA' && faces.length > 0 && (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                        Faces in view
                    </Typography>
                    {faces.map((employee) => (
                        <FaceRow key={employee.id} employee={employee} />
                    ))}
                </Box>
            )}
        </Box>
    );
}
