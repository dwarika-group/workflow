import { Box } from '@mui/material';
import GroupAddIcon from '@mui/icons-material/GroupAddTwoTone';
import SkipIcon from '@mui/icons-material/SkipNextTwoTone';
import { ConfirmDialog, EmployeePicker, OptionPicker, TooltipButton } from 'components';
import { APP_SPACING } from 'config/theme';
import { actionIconBoxSx } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { useConfirmAction } from '../hooks/useConfirmAction';
import { doerPickConfirmMessage, EVERYONE, EVERYONE_LABEL, pickedEmployee, toDoerChoice } from '../utility/doerChoice';
import type { DoerPick } from '../utility/doerChoice';
import type { DoerChoice } from './Task.types';

export function DoerChoiceControls({
    doerIds,
    chosenDoerId,
    assigned = false,
    readOnly = false,
    disabled = false,
    onChoose,
}: {
    doerIds: string[];
    chosenDoerId?: string | null;
    assigned?: boolean;
    readOnly?: boolean;
    disabled?: boolean;
    onChoose: (choice: DoerChoice) => void;
}) {
    const { getEmployeeById } = useEmployeeContext();
    const actionsDisabled = disabled || readOnly;
    const confirm = useConfirmAction<DoerPick>((pick) => {
        if (!actionsDisabled) onChoose(toDoerChoice(pick));
    });
    const chosenEmployee = chosenDoerId ? getEmployeeById(chosenDoerId) : null;
    const choiceLabel = assigned ? (chosenDoerId ? chosenEmployee?.name : EVERYONE_LABEL) : undefined;
    const choiceBoxSx = {
        ...actionIconBoxSx,
        width: '100%',
        boxSizing: 'border-box',
        ...(!actionsDisabled && { '&:hover': { borderColor: 'text.primary' } }),
    } as const;

    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: `minmax(0, 1fr) repeat(2, ${actionIconBoxSx.width}px)`,
                alignItems: 'center',
                gap: APP_SPACING.xs,
                width: '100%',
            }}
        >
            <Box sx={{ minWidth: 0 }}>
                {readOnly ? (
                    <OptionPicker
                        fullWidth
                        options={choiceLabel ? [{ value: choiceLabel, label: choiceLabel }] : []}
                        value={choiceLabel ?? null}
                        onChange={() => {}}
                        label={assigned && !chosenDoerId ? 'Doers' : 'Doer'}
                        disabled
                    />
                ) : (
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
                )}
            </Box>
            <Box component="span" sx={choiceBoxSx}>
                <TooltipButton
                    label="Everyone"
                    aria-label="assign step to everyone"
                    aria-pressed={assigned && !chosenDoerId}
                    color={assigned && !chosenDoerId ? 'primary' : 'default'}
                    onClick={() => confirm.request(EVERYONE)}
                    disabled={actionsDisabled}
                >
                    <GroupAddIcon />
                </TooltipButton>
            </Box>
            <Box component="span" sx={choiceBoxSx}>
                <TooltipButton
                    label="Skip"
                    aria-label="skip step"
                    onClick={() => confirm.request(null)}
                    disabled={actionsDisabled}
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
