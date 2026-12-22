import EditIcon from '@mui/icons-material/EditTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';

export const DEVICE_ITEM_GRID_MIN = 320;

export const DEVICE_MENU = [
    { id: 'preview', label: 'Preview', icon: PreviewIcon },
    { id: 'edit', label: 'Modify', icon: EditIcon },
    { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const },
];
