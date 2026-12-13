import type { ReactNode } from 'react';
import { Box, Chip, Typography } from '@mui/material';
import { StepNumberAvatar, DoersChip } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { spaceBetween } from 'config/theme';
import { formatDuration } from 'components/FormEngine/duration';
import { stepNameSx } from './StepSummary.model';

export interface StepSummaryProps {
    number: number;
    step: {
        type: string;
        name: string;
        color: string | null;
        duration: number;
        doer_ids: string[];
        setting_async_mode: boolean;
        setting_utility_mode: boolean;
    };
    action?: ReactNode;
    isDoerDisabled?: (id: string) => boolean;
}

function StepChip({ label }: { label: string }) {
    return (
        <Chip
            label={label}
            variant="outlined"
            color="secondary"
            size="small"
            sx={{ bgcolor: 'searchBar.background' }}
        />
    );
}

export function StepSummary({ number, step, action, isDoerDisabled }: StepSummaryProps) {
    const { getEmployeeById } = useEmployeeContext();
    const doers = (step.doer_ids ?? []).map((id) => getEmployeeById(id)).filter((e): e is NonNullable<typeof e> => !!e);

    return (
        <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                <StepNumberAvatar number={number} color={step.color} />
                <Typography variant="caption" component="p" sx={stepNameSx}>
                    {step.name}
                </Typography>
                {action}
            </Box>
            <Box sx={{ ...spaceBetween, mx: 1 }}>
                <StepChip
                    label={
                        step.type === 'LINK'
                            ? step.setting_async_mode
                                ? 'Async'
                                : 'Sync'
                            : step.setting_utility_mode
                              ? 'Async'
                              : formatDuration(step.duration)
                    }
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {step.type === 'LINK' ? (
                        <StepChip label="System" />
                    ) : doers.length === 0 ? (
                        <StepChip label="Unassigned" />
                    ) : (
                        <DoersChip doers={doers} isEmployeeDisabled={isDoerDisabled} />
                    )}
                </Box>
            </Box>
        </>
    );
}
