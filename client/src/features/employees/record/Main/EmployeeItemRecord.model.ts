import ViewIcon from '@mui/icons-material/VisibilityTwoTone';
import ModifyIcon from '@mui/icons-material/ContentCutTwoTone';
import DeactivateIcon from '@mui/icons-material/PersonOffTwoTone';
import ReactivateIcon from '@mui/icons-material/HowToRegTwoTone';
import LeaderboardIcon from '@mui/icons-material/DonutSmallTwoTone';
import DatasetIcon from '@mui/icons-material/DatasetTwoTone';

export const EMPLOYEE_ITEM_GRID_MIN = 385;

export const READ_MENU = [
    { id: 'PERFORMANCE', label: 'Analyze', icon: LeaderboardIcon },
    { id: 'ATTENDANCE', label: 'Records', icon: DatasetIcon },
    { id: 'view', label: 'Preview', icon: ViewIcon },
];

export const ACTIVE_MENU = [
    ...READ_MENU,
    { id: 'edit', label: 'Modify', icon: ModifyIcon },
    { id: 'delete', label: 'Deactivate', icon: DeactivateIcon, color: 'error' as const },
];

export const DELETED_MENU = [{ id: 'restore', label: 'Reactivate', icon: ReactivateIcon }];
