import ModifyIcon from '@mui/icons-material/ContentCutTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';

export const DEVICE_MENU = [
    { id: 'preview', label: 'Preview', icon: PreviewIcon },
    { id: 'edit', label: 'Modify', icon: ModifyIcon },
    { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const },
];
