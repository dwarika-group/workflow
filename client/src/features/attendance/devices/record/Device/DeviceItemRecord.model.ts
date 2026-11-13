import EditIcon from '@mui/icons-material/EditTwoTone';
import DeleteIcon from '@mui/icons-material/DeleteTwoTone';
import PreviewIcon from '@mui/icons-material/VisibilityTwoTone';
import RepairIcon from '@mui/icons-material/HandymanTwoTone';
import RestoreIcon from '@mui/icons-material/RestoreTwoTone';
import GroupIcon from '@mui/icons-material/GroupTwoTone';
import DebugIcon from '@mui/icons-material/BugReportTwoTone';

export const DEVICE_ITEM_GRID_MIN = 320;
export const MIN_PREVIEW_DELAY_MS = 1000;

export const DEVICE_MENU = [
    { id: 'employees', label: 'Employees', icon: GroupIcon },
    { id: 'preview', label: 'Preview', icon: PreviewIcon },
    { id: 'edit', label: 'Modify', icon: EditIcon },
    { id: 'restore', label: 'Restore', icon: RestoreIcon },
    { id: 'repair', label: 'Repair', icon: RepairIcon },
    { id: 'debug', label: 'Debug', icon: DebugIcon },
    { id: 'remove', label: 'Remove', icon: DeleteIcon, color: 'error' as const },
];
