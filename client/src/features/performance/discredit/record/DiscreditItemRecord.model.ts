import EditIcon from '@mui/icons-material/EditTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';

export const DISCREDIT_ITEM_GRID_MIN = 560;
export const MIN_EDIT_DELAY_MS = 1000;

export const BASE_MENU = [
    { id: 'edit', label: 'Modify', icon: EditIcon },
    { id: 'withdraw', label: 'Withdraw', icon: DeleteIcon, color: 'error' as const },
];
