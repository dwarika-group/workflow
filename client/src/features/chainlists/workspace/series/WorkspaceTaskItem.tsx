import { memo } from 'react';
import { Accordion, AccordionSummary, Avatar, Box, Chip, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMoreTwoTone';
import WorkspacesTwoToneIcon from '@mui/icons-material/WorkspacesTwoTone';
import { ContentCard } from 'components';
import { useWorkspaceTaskExpanded } from './WorkspaceTaskItem.viewmodel';
import WorkspaceTaskDetails from './WorkspaceTaskDetails';
import type { ChainlistStep } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistFile, DoerChoice, PointResolution } from 'features/chainlists/shared/series/Task.types';
import type { WorkspaceTask } from './WorkspaceView.types';
import { isTemporaryRowId } from 'features/chainlists/shared/utility/removedRows';

interface WorkspaceTaskItemProps {
    task: WorkspaceTask;
    canWrite: boolean;
    persistExpansion: boolean;
    writeDisabled?: boolean;
    actionsPending?: boolean;
    pendingDoerChoice?: DoerChoice;
    step: ChainlistStep | undefined;
    stepNumber: number;
    index: number;
    onResolve: (taskId: string, resolution: PointResolution) => void;
    onUploadFiles: (taskId: string, files: File[]) => Promise<void>;
    onDeleteAttachment: (taskId: string, file: ChainlistFile) => void;
    onDeleteFormPhoto: (rowId: string, file: ChainlistFile) => void;
    onSaveRemarks: (taskId: string, value: string, expected: string) => void;
    onChooseDoer: (taskId: string, doerChoice: DoerChoice) => void;
    onRemoveRow: (rowId: string) => void;
}

export default memo(function WorkspaceTaskItem({
    task,
    canWrite,
    persistExpansion,
    writeDisabled,
    actionsPending,
    pendingDoerChoice,
    step,
    stepNumber,
    index,
    onResolve,
    onUploadFiles,
    onDeleteAttachment,
    onDeleteFormPhoto,
    onSaveRemarks,
    onChooseDoer,
    onRemoveRow,
}: WorkspaceTaskItemProps) {
    const temporary = isTemporaryRowId(task.row_id);
    const pending = temporary || actionsPending;
    const { expanded, setExpanded } = useWorkspaceTaskExpanded(task.id, persistExpansion && !temporary);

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
                            <WorkspacesTwoToneIcon fontSize="small" />
                        </Avatar>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                            <Typography variant="body1" noWrap>
                                {task.project_name}
                            </Typography>
                            <Typography variant="caption" component="p" noWrap sx={{ m: 0 }}>
                                {task.blueprint_name}
                            </Typography>
                        </Box>
                        <Chip
                            label={`#${task.serial_number}`}
                            size="small"
                            variant="outlined"
                            color="secondary"
                            sx={{ bgcolor: 'searchBar.background', flexShrink: 0 }}
                        />
                    </Box>
                </AccordionSummary>
                <WorkspaceTaskDetails
                    task={task}
                    canWrite={canWrite && !task.completed_at}
                    writeDisabled={writeDisabled || pending}
                    actionsPending={pending}
                    pendingDoerChoice={pendingDoerChoice}
                    step={step}
                    stepNumber={stepNumber}
                    onResolve={onResolve}
                    onUploadFiles={onUploadFiles}
                    onDeleteAttachment={onDeleteAttachment}
                    onDeleteFormPhoto={onDeleteFormPhoto}
                    onSaveRemarks={onSaveRemarks}
                    onChooseDoer={onChooseDoer}
                    onRemoveRow={onRemoveRow}
                />
            </Accordion>
        </ContentCard>
    );
});
