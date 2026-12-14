import { memo, useEffect } from 'react';
import { Accordion, AccordionSummary, Avatar, Box, Chip, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMoreTwoTone';
import MoreVertIcon from '@mui/icons-material/MoreVertTwoTone';
import BlueprintIcon from '@mui/icons-material/DeviceHubTwoTone';
import { DetailsTooltip, DetailsTooltipRow } from 'components/DetailsTooltip/DetailsTooltip';
import { ContentCard, TooltipButton } from 'components';
import { isTempId } from './BlueprintItem.model';
import { useBlueprintExpanded } from './BlueprintItem.viewmodel';
import BlueprintStepsGrid from './BlueprintStepsGrid';
import type { BlueprintItemProps } from './BlueprintItem.types';

export default memo(function BlueprintItem({
    record,
    blueprintById,
    isMenuOpen,
    menuDisabled,
    index,
    canWrite = true,
    onMenuOpen,
    onAddStep,
    onAddLinkStep,
    onSwapSteps,
    onMoveSteps,
    reorderModeArmed,
    onExpandedChange,
    pendingIds,
    stepMenuOpenId,
    onStepMenuOpen,
}: BlueprintItemProps) {
    const { expanded, setExpanded } = useBlueprintExpanded(record.id);
    const blueprintPending = isTempId(record.id) || pendingIds?.has(record.id);

    useEffect(() => {
        onExpandedChange(record.id, expanded);
    }, [onExpandedChange, record.id, expanded]);

    return (
        <ContentCard index={index} contentSx={{ p: 0, '&:last-child': { pb: 0 } }}>
            <Accordion
                expanded={expanded}
                onChange={(_, isExpanded) => setExpanded(isExpanded)}
                disableGutters
                elevation={0}
                slotProps={{ transition: { unmountOnExit: true } }}
                sx={{ bgcolor: 'transparent', '&::before': { display: 'none' } }}
            >
                <AccordionSummary
                    component="div"
                    sx={{ py: 0.5, '& .MuiAccordionSummary-content': { minWidth: 0 } }}
                    expandIcon={
                        <Box sx={{ display: 'flex', p: 1 }}>
                            <ExpandMoreIcon />
                        </Box>
                    }
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, width: '100%', minWidth: 0 }}>
                        <Avatar
                            sx={{
                                width: 36,
                                height: 36,
                                bgcolor: 'primary.main',
                                color: 'primary.contrastText',
                                flexShrink: 0,
                            }}
                        >
                            <BlueprintIcon fontSize="small" />
                        </Avatar>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body1" noWrap>
                                {record.name}
                            </Typography>
                            <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                                {record.description}
                            </Typography>
                        </Box>
                        {record.parents.length > 0 && (
                            <DetailsTooltip
                                rows={record.parents.map(({ id, name }) => {
                                    const parent = blueprintById.get(id);
                                    return (
                                        <DetailsTooltipRow
                                            key={id}
                                            leading={
                                                <Avatar
                                                    sx={{
                                                        width: 34,
                                                        height: 34,
                                                        bgcolor: 'primary.main',
                                                        color: 'primary.contrastText',
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    <BlueprintIcon fontSize="small" />
                                                </Avatar>
                                            }
                                            primaryText={parent?.name ?? name}
                                            secondaryText={parent?.description}
                                        />
                                    );
                                })}
                            >
                                <Chip
                                    tabIndex={0}
                                    label={`${record.parents.length} parent${record.parents.length > 1 ? 's' : ''}`}
                                    size="small"
                                    variant="outlined"
                                    color="secondary"
                                    sx={{ bgcolor: 'searchBar.background', flexShrink: 0 }}
                                />
                            </DetailsTooltip>
                        )}
                        <TooltipButton
                            label="Options"
                            aria-label="options"
                            disabled={!canWrite || blueprintPending || menuDisabled}
                            onClick={(e) => {
                                e.stopPropagation();
                                onMenuOpen?.(record.id, e.currentTarget);
                            }}
                            sx={{
                                color: isMenuOpen ? 'action.active' : 'inherit',
                                bgcolor: isMenuOpen ? 'action.hover' : 'transparent',
                            }}
                        >
                            <MoreVertIcon fontSize="inherit" />
                        </TooltipButton>
                    </Box>
                </AccordionSummary>
                <BlueprintStepsGrid
                    record={record}
                    canWrite={canWrite}
                    onAddStep={onAddStep}
                    onAddLinkStep={onAddLinkStep}
                    onSwapSteps={onSwapSteps}
                    onMoveSteps={onMoveSteps}
                    reorderModeArmed={reorderModeArmed}
                    pendingIds={pendingIds}
                    stepMenuOpenId={stepMenuOpenId}
                    onStepMenuOpen={onStepMenuOpen}
                />
            </Accordion>
        </ContentCard>
    );
});
