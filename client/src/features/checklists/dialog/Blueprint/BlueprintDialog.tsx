import SyncDisabledIcon from '@mui/icons-material/SyncDisabledTwoTone';
import { ContentDialog, ContentDialogRowList, ConfirmDialog } from 'components';
import { TaskInputRow } from 'features/checklists/dialog/Main/ChecklistDialog';
import { useBlueprintDialogViewModel } from './BlueprintDialog.viewmodel';
import type { BlueprintDialogProps } from './BlueprintDialog.types';
import { APP_SPACING } from 'config/theme';

const VISIBLE_RULE_ROWS = 7;
const RULE_ROW_HEIGHT = 56;

export default function BlueprintDialog({ isOpen, onClose, onDiscontinue }: BlueprintDialogProps) {
    const {
        frequency,
        tabs,
        setFrequency,
        rows,
        loading,
        discontinueTarget,
        requestDiscontinue,
        cancelDiscontinue,
        confirmDiscontinue,
    } = useBlueprintDialogViewModel(isOpen, onDiscontinue);

    return (
        <>
            <ContentDialog
                isOpen={isOpen}
                title="Repeating blueprint"
                tabs={
                    frequency
                        ? {
                              label: 'Frequency',
                              items: tabs,
                              value: frequency,
                              onChange: setFrequency,
                              showScrollButtons: true,
                          }
                        : undefined
                }
                type="preview"
                onCancel={onClose}
                sx={{
                    '& .MuiDialogContent-root': {
                        display: 'flex',
                        flexDirection: 'column',
                        minHeight: 0,
                        overflow: 'hidden',
                    },
                }}
            >
                <ContentDialogRowList
                    rows={rows}
                    sx={{
                        boxSizing: 'border-box',
                        minHeight: 0,
                        maxHeight: 'none',
                        height: (theme) =>
                            `calc(${VISIBLE_RULE_ROWS * RULE_ROW_HEIGHT}px + ${theme.spacing((VISIBLE_RULE_ROWS + 1) * APP_SPACING.xs)} + 2px)`,
                    }}
                    getRowKey={(rule) => rule.id}
                    loading={loading}
                    loadingText="Loading your tasks..."
                    emptyText="No repeating tasks"
                    renderRow={(rule, index) => (
                        <TaskInputRow
                            index={index}
                            value={rule.name}
                            disabled
                            actionEnabled
                            actionLabel="Discontinue"
                            actionIcon={<SyncDisabledIcon fontSize="inherit" />}
                            onAction={() => requestDiscontinue(rule)}
                        />
                    )}
                />
            </ContentDialog>
            <ConfirmDialog
                isOpen={discontinueTarget !== null}
                itemPresent={rows.some(({ id }) => id === discontinueTarget?.id)}
                description="Do you really want to discontinue this rule?"
                onCancel={cancelDiscontinue}
                onConfirm={confirmDiscontinue}
            />
        </>
    );
}
