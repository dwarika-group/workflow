import { memo } from 'react';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import { EmployeeAvatar, TooltipButton } from 'components';
import type { DeviceEmployeeItemProps } from './DeviceEmployeeItem.types';

export default memo(function DeviceEmployeeItem({
    employeeId,
    emp,
    avatarSrc,
    isDeleting,
    disabled,
    onDelete,
}: DeviceEmployeeItemProps) {
    return (
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Box
                sx={{
                    flex: 1,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    px: 1.5,
                    minHeight: 56,
                    border: '1px solid',
                    borderColor: (t) => alpha(t.palette.text.primary, 0.23),
                    borderRadius: 1,
                    minWidth: 0,
                }}
            >
                <EmployeeAvatar
                    employeeId={employeeId}
                    src={avatarSrc}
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
                <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" noWrap>
                        {emp?.name ?? employeeId}
                    </Typography>
                    <Typography variant="caption" component="p" noWrap sx={{ m: 0, color: 'text.secondary' }}>
                        {emp?.designation ?? '—'}
                    </Typography>
                </Box>
            </Box>
            <Box
                component="span"
                sx={{
                    width: 56,
                    height: 56,
                    flexShrink: 0,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid',
                    borderColor: (t) => alpha(t.palette.text.primary, 0.23),
                    borderRadius: 1,
                    '&:hover': { borderColor: 'text.primary' },
                }}
            >
                {isDeleting ? (
                    <CircularProgress size={18} />
                ) : (
                    <TooltipButton
                        label="Remove"
                        color="error"
                        disabled={disabled}
                        onClick={() => onDelete(employeeId)}
                    >
                        <DeleteIcon />
                    </TooltipButton>
                )}
            </Box>
        </Stack>
    );
});
