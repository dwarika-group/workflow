import { memo } from 'react';
import { Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { STORAGE_GB } from '@shared/storage-limits';
import { GaugeRing } from 'components';
import type { StorageSummary } from 'providers/AuthProvider';

const gb = (bytes: number) => Number((bytes / STORAGE_GB).toFixed(1));

export const EmployeeStorageGauge = memo(function EmployeeStorageGauge({ storage }: { storage: StorageSummary }) {
    const theme = useTheme();
    const full = storage.limit > 0 && storage.left === 0;
    const color = full ? theme.palette.error.main : theme.palette.primary.main;

    return (
        <GaugeRing ratio={storage.limit > 0 ? Math.min(storage.used / storage.limit, 1) : 0} color={color}>
            <Typography sx={{ fontWeight: 700, fontSize: '0.7rem', color }}>
                {gb(storage.used)}/{gb(storage.limit)} GB
            </Typography>
        </GaugeRing>
    );
});
