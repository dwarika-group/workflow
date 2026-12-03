import { Box } from '@mui/material';
import { OptionPicker, YearPicker, ContentDialog, ContentDialogState, isFieldsValid } from 'components';
import type { SearchFilters } from './LayoutProvider.types';
import { useSearchFilterDialogViewModel } from './SearchFilterDialog.viewmodel';
import { APP_SPACING } from 'config/theme';

const ORDER_OPTIONS = [
    { label: 'Newest', value: 'NEWEST' as const },
    { label: 'Oldest', value: 'OLDEST' as const },
];

interface SearchFilterDialogProps {
    isOpen: boolean;
    filters: SearchFilters;
    yearDisabled?: boolean;
    orderDisabled?: boolean;
    onClose: () => void;
    onSave: (filters: SearchFilters) => void;
}

export function SearchFilterDialog({
    isOpen,
    filters,
    yearDisabled,
    orderDisabled,
    onClose,
    onSave,
}: SearchFilterDialogProps) {
    const { draft, setDraft, initialRef, handleSave } = useSearchFilterDialogViewModel({
        isOpen,
        filters,
        onSave,
        onClose,
    });

    return (
        <ContentDialog
            isOpen={isOpen}
            title="Filter results"
            type="filter"
            onCancel={onClose}
            onConfirm={handleSave}
            confirmLabel="Save"
        >
            <ContentDialogState
                valid={isFieldsValid([draft.order, draft.year])}
                current={draft}
                initialRef={initialRef}
            />
            <Box sx={{ display: 'flex', gap: APP_SPACING }}>
                <OptionPicker
                    fullWidth
                    required
                    label="Order"
                    disabled={orderDisabled}
                    options={ORDER_OPTIONS}
                    value={draft.order}
                    onChange={(v) => setDraft((prev) => ({ ...prev, order: v as SearchFilters['order'] }))}
                />
                <YearPicker
                    fullWidth
                    required
                    disabled={yearDisabled}
                    value={draft.year}
                    onChange={(v) => setDraft((prev) => ({ ...prev, year: v }))}
                />
            </Box>
        </ContentDialog>
    );
}
