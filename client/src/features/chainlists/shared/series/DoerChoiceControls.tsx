import { Box } from '@mui/material';
import GroupAddIcon from '@mui/icons-material/GroupAddTwoTone';
import SkipIcon from '@mui/icons-material/SkipNextTwoTone';
import { ConfirmDialog, DialogInstances, EmployeePicker, OptionPicker, TooltipButton, useDialog } from 'components';
import { APP_SPACING } from 'config/theme';
import { actionIconBoxSx } from 'features/chainlists/timeline/series/ProjectTaskRow.model';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import { EVERYONE, EVERYONE_LABEL, toDoerChoice } from 'features/chainlists/shared/utility/doerChoice';
import type { DoerPick } from 'features/chainlists/shared/utility/doerChoice';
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
    const everyoneAssigned = assigned && !chosenDoerId;
    const choose = (pick: DoerPick) => {
        if (!actionsDisabled) onChoose(toDoerChoice(pick));
    };
    const skipConfirm = useDialog<null>();
    const chosenEmployee = chosenDoerId ? getEmployeeById(chosenDoerId) : null;
    const choiceLabel = assigned ? (chosenDoerId ? chosenEmployee?.name : EVERYONE_LABEL) : undefined;
    const choiceBoxSx = {
        ...actionIconBoxSx,
        width: '100%',
        boxSizing: 'border-box',
        '&:hover:has(button:enabled)': { borderColor: 'text.primary' },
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
                {readOnly || (disabled && everyoneAssigned) ? (
                    <OptionPicker
                        fullWidth
                        options={choiceLabel ? [{ value: choiceLabel, label: choiceLabel }] : []}
                        value={choiceLabel ?? null}
                        onChange={() => {}}
                        label={readOnly && everyoneAssigned ? 'Doers' : 'Doer'}
                        required={!readOnly}
                        disabled
                    />
                ) : (
                    <EmployeePicker
                        pickerMode="single"
                        required
                        label="Doer"
                        emptyValueLabel={everyoneAssigned ? EVERYONE_LABEL : undefined}
                        value={chosenEmployee ?? null}
                        onChange={(employee) => {
                            if (employee) choose(employee);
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
                    onClick={() => choose(EVERYONE)}
                    disabled={actionsDisabled || everyoneAssigned}
                >
                    <GroupAddIcon />
                </TooltipButton>
            </Box>
            <Box component="span" sx={choiceBoxSx}>
                <TooltipButton
                    label="Skip"
                    aria-label="skip step"
                    onClick={() => skipConfirm.open(null)}
                    disabled={actionsDisabled}
                >
                    <SkipIcon />
                </TooltipButton>
            </Box>
            <DialogInstances of={skipConfirm}>
                {(skip, { isOpen, close }) => (
                    <ConfirmDialog
                        isOpen={isOpen}
                        description="Do you really want to skip this step?"
                        onCancel={close}
                        onConfirm={() => {
                            choose(skip);
                            close();
                        }}
                    />
                )}
            </DialogInstances>
        </Box>
    );
}
