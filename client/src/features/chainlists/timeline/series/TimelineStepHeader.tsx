import { Fragment, memo } from 'react';
import { Box, Chip, Typography } from '@mui/material';
import { StepNumberAvatar, DoersChip } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { spaceBetween } from 'config/theme';
import { formatDuration } from 'components/FormEngine/duration';
import { CONNECTOR_WIDTH, getCardWidth } from './ProjectTaskRow.model';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';

function HeaderStepCard({ step, index }: { step: ChainlistStep; index: number }) {
    const { getEmployeeById } = useEmployeeContext();
    const doers = (step.doer_ids ?? []).map((id) => getEmployeeById(id)).filter((e): e is NonNullable<typeof e> => !!e);

    return (
        <Box
            sx={{
                width: getCardWidth(step),
                flexShrink: 0,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 1,
                bgcolor: 'searchBar.background',
                p: 2,
            }}
        >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                <StepNumberAvatar number={index + 1} color={step.color} />
                <Typography
                    variant="caption"
                    component="p"
                    sx={{
                        m: 0,
                        flex: 1,
                        minWidth: 0,
                        wordBreak: 'break-word',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        minHeight: (theme) => `calc(${theme.typography.caption.lineHeight} * 2em)`,
                    }}
                >
                    {step.name}
                </Typography>
            </Box>
            <Box sx={{ ...spaceBetween, mx: 1 }}>
                <Chip
                    label={
                        step.type === 'LINK'
                            ? step.setting_async_mode
                                ? 'Async'
                                : 'Sync'
                            : step.setting_utility_mode
                              ? 'Async'
                              : formatDuration(step.duration)
                    }
                    variant="outlined"
                    color="secondary"
                    size="small"
                    sx={{ bgcolor: 'searchBar.background' }}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {step.type === 'LINK' ? (
                        <Chip
                            label="System"
                            variant="outlined"
                            color="secondary"
                            size="small"
                            sx={{ bgcolor: 'searchBar.background' }}
                        />
                    ) : doers.length === 0 ? (
                        <Chip
                            label="Unassigned"
                            variant="outlined"
                            color="secondary"
                            size="small"
                            sx={{ bgcolor: 'searchBar.background' }}
                        />
                    ) : (
                        <DoersChip doers={doers} />
                    )}
                </Box>
            </Box>
        </Box>
    );
}

export default memo(function TimelineStepHeader({ steps }: { steps: ChainlistStep[] }) {
    return (
        <Box sx={{ display: 'flex', alignItems: 'stretch', pr: '1px' }}>
            {steps.map((step, index) => (
                <Fragment key={step.id}>
                    <HeaderStepCard step={step} index={index} />
                    {index < steps.length - 1 && (
                        <Box
                            sx={{
                                width: CONNECTOR_WIDTH,
                                flexShrink: 0,
                                display: 'flex',
                                alignItems: 'center',
                            }}
                        >
                            <Box sx={{ width: '100%', height: 2, bgcolor: 'divider' }} />
                        </Box>
                    )}
                </Fragment>
            ))}
        </Box>
    );
});
