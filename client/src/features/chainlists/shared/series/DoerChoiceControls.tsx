import { Box } from '@mui/material';
import GroupAddIcon from '@mui/icons-material/GroupAddTwoTone';
import SkipIcon from '@mui/icons-material/SkipNextTwoTone';
import { ConfirmDialog, EmployeePicker, TooltipButton } from 'components';
import { APP_SPACING } from 'config/theme';
import { actionIconBoxSx, DOER_CHOICE_WIDTH } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useConfirmAction } from '../hooks/useConfirmAction';
import { doerPickConfirmMessage, EVERYONE, pickedEmployee, toDoerChoice } from '../utility/doerChoice';
import type { DoerPick } from '../utility/doerChoice';
import type { DoerChoice } from './Task.types';

export function DoerChoiceControls({
    doerIds,
    chosenDoerId,
    assigned = false,
    disabled = false,
    onChoose,
}: {
    doerIds: string[];
    chosenDoerId?: string | null;
    assigned?: boolean;
    disabled?: boolean;
    onChoose: (choice: DoerChoice) => void;
}) {
    const { getEmployeeById } = useEmployeeContext();
    const confirm = useConfirmAction<DoerPick>((pick) => onChoose(toDoerChoice(pick)));
    const chosenEmployee = chosenDoerId ? getEmployeeById(chosenDoerId) : null;
    const choiceBoxSx = {
        ...actionIconBoxSx,
        width: '100%',
        boxSizing: 'border-box',
        ...(!disabled && { '&:hover': { borderColor: 'text.primary' } }),
    } as const;

    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: assigned
                    ? 'minmax(0, 3fr) repeat(2, minmax(0, 1fr))'
                    : `minmax(0, 1fr) repeat(2, ${actionIconBoxSx.width}px)`,
                alignItems: 'center',
                gap: APP_SPACING.xs,
                width: '100%',
                maxWidth: assigned ? DOER_CHOICE_WIDTH : undefined,
            }}
        >
            <Box sx={{ minWidth: 0 }}>
                <EmployeePicker
                    pickerMode="single"
                    required
                    label="Doer"
                    value={pickedEmployee(confirm.pending?.value) ?? chosenEmployee ?? null}
                    onChange={(employee) => {
                        if (employee) confirm.request(employee);
                    }}
                    filterIds={doerIds}
                    filterType="whitelist"
                    filterMode="removed"
                    disabled={disabled}
                />
            </Box>
            <Box component="span" sx={choiceBoxSx}>
                <TooltipButton
                    label="Distribute"
                    aria-label="distribute step"
                    aria-pressed={assigned && !chosenDoerId}
                    color={assigned && !chosenDoerId ? 'primary' : 'default'}
                    onClick={() => confirm.request(EVERYONE)}
                    disabled={disabled}
                >
                    <GroupAddIcon />
                </TooltipButton>
            </Box>
            <Box component="span" sx={choiceBoxSx}>
                <TooltipButton
                    label="Skip"
                    aria-label="skip step"
                    onClick={() => confirm.request(null)}
                    disabled={disabled}
                >
                    <SkipIcon />
                </TooltipButton>
            </Box>
            <ConfirmDialog
                isOpen={confirm.pending !== null}
                description={doerPickConfirmMessage(confirm.pending?.value)}
                onCancel={confirm.cancel}
                onConfirm={confirm.confirm}
            />
        </Box>
    );
}
