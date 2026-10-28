import { memo } from 'react';
import { Chip, Tooltip } from '@mui/material';
import { useAuthContext } from 'providers/AuthProvider';
import { getFirstName } from 'utils/name';

export interface DoersChipDoer {
    id: string;
    name: string;
}

export interface DoersChipProps {
    doers: DoersChipDoer[];
}

const MAX_NAME_CHARS = 5;

const shortenName = (name: string): string =>
    name.length > MAX_NAME_CHARS ? `${name.slice(0, MAX_NAME_CHARS)}…` : name;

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

    if (doers.length === 1) return chip;

    return <Tooltip title={doers.map((d) => getFirstName(d.name)).join(', ')}>{chip}</Tooltip>;
});
