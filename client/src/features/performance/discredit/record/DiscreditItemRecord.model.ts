import ModifyIcon from '@mui/icons-material/ContentCutTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';

export { TIMETABLE_GRID_MIN as DISCREDIT_ITEM_GRID_MIN } from 'features/timetables/shared/series/TimetableGrid';

export const BASE_MENU = [
    { id: 'edit', label: 'Modify', icon: ModifyIcon },
    { id: 'withdraw', label: 'Withdraw', icon: DeleteIcon, color: 'error' as const },
];
