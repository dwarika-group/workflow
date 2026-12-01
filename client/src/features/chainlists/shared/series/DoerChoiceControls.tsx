import { Box } from '@mui/material';
import GroupAddIcon from '@mui/icons-material/GroupAddTwoTone';
import SkipIcon from '@mui/icons-material/SkipNextTwoTone';
import { ConfirmDialog, EmployeePicker, TooltipButton } from 'components';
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

    return (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, width: '100%' }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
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
            <TooltipButton
                label="Skip"
                aria-label="skip step"
                onClick={() => confirm.request(null)}
                disabled={disabled}
            >
                <SkipIcon />
            </TooltipButton>
            <ConfirmDialog
                isOpen={confirm.pending !== null}
                description={doerPickConfirmMessage(confirm.pending?.value)}
                onCancel={confirm.cancel}
                onConfirm={confirm.confirm}
            />
        </Box>
    );
}
