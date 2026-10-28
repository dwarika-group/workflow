import { TextField } from '@mui/material';
import { ContentDialog, ContentDialogRowList } from 'components/Dialog/ContentDialog';
import { useBlueprintParentsDialogViewModel } from './BlueprintParentsDialog.viewmodel';
import type { BlueprintParentsDialogProps } from './BlueprintParentsDialog.types';

export default function BlueprintParentsDialog({ isOpen, title, items, onClose }: BlueprintParentsDialogProps) {
    const { title: frozenTitle, items: frozenItems } = useBlueprintParentsDialogViewModel({ isOpen, title, items });

    return (
        <ContentDialog isOpen={isOpen} title={frozenTitle} type="preview" onCancel={onClose}>
            <ContentDialogRowList
                rows={frozenItems}
                getRowKey={(item) => item.id}
                renderRow={(item, index) => (
                    <TextField label={`Blueprint ${index + 1}`} value={item.name} fullWidth disabled />
                )}
            />
        </ContentDialog>
    );
}
