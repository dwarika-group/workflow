import { Box, Checkbox, Switch, Typography } from '@mui/material';
import type { SettingToggleRowProps } from './SettingToggleRow.types';

export function SettingToggleRow({
    control = 'switch',
    checked,
    onChange,
    disabled,
    label,
    description,
    error,
    trailing,
}: SettingToggleRowProps) {
    const Control = control === 'checkbox' ? Checkbox : Switch;

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: 1, minWidth: 0 }}>
                <Control checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
                <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body1" noWrap>
                        {label}
                    </Typography>
                    <Typography
                        variant="caption"
                        component="p"
                        noWrap
                        sx={{ m: 0 }}
                        color={error ? 'error' : 'text.secondary'}
                    >
                        {error ?? description}
                    </Typography>
                </Box>
            </Box>
            {trailing}
        </Box>
    );
}
