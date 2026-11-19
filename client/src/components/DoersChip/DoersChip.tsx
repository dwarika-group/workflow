import { memo } from 'react';
import { Box, Chip, Tooltip, Typography } from '@mui/material';
import { EmployeeAvatar } from 'components/EmployeeAvatar/EmployeeAvatar';
import { useProtectedFile } from 'hooks/useProtectedFile';
import { useAuthContext } from 'providers/AuthProvider';
import { avatarSx } from 'providers/LayoutProvider/LayoutProvider.model';
import { getFirstName } from 'utils/name';

export interface DoersChipDoer {
    id: string;
    name: string;
    designation?: string;
    avatar_url?: string;
}

export interface DoersChipProps {
    doers: DoersChipDoer[];
}

const MAX_NAME_CHARS = 5;

const shortenName = (name: string): string =>
    name.length > MAX_NAME_CHARS ? `${name.slice(0, MAX_NAME_CHARS)}…` : name;

function DoerTooltipEntry({ doer }: { doer: DoersChipDoer }) {
    const avatar = useProtectedFile(doer.avatar_url);
    return (
        <Box component="li" sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <EmployeeAvatar
                employeeId={doer.id}
                src={avatar}
                alt={doer.name}
                sx={{ ...avatarSx, width: 34, height: 34 }}
            />
            <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography variant="body2">{doer.name}</Typography>
                <Typography variant="caption" component="p" sx={{ m: 0 }}>
                    {doer.designation || '—'}
                </Typography>
            </Box>
        </Box>
    );
}

export const DoersChip = memo(function DoersChip({ doers }: DoersChipProps) {
    const { user } = useAuthContext();
    if (doers.length === 0) return null;

    const authDoer = doers.find((d) => d.id === user?.id);
    const primary = authDoer ?? doers[0];
    const othersCount = doers.length - 1;
    const label =
        doers.length === 1
            ? getFirstName(primary.name)
            : `${shortenName(getFirstName(primary.name))} + ${othersCount} other${othersCount > 1 ? 's' : ''}`;

    const chip = (
        <Chip
            label={label}
            variant="outlined"
            color="secondary"
            size="small"
            sx={{ bgcolor: 'searchBar.background' }}
        />
    );

    return (
        <Tooltip
            title={
                <Box component="ul" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, m: 0, p: 1.5 }}>
                    {doers.map((doer) => (
                        <DoerTooltipEntry key={doer.id} doer={doer} />
                    ))}
                </Box>
            }
            slotProps={{
                tooltip: {
                    sx: {
                        maxWidth: 'min(320px, calc(100vw - 24px))',
                        width: 'max-content',
                        boxSizing: 'border-box',
                        p: 0,
                    },
                },
            }}
        >
            {chip}
        </Tooltip>
    );
});
