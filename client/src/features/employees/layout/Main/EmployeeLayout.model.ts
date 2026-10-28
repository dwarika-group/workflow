import PersonIcon from '@mui/icons-material/PersonTwoTone';
import PersonOffIcon from '@mui/icons-material/PersonOffTwoTone';

export const TABS = [
    { id: 'ACTIVE', label: 'Active', icon: PersonIcon },
    { id: 'INACTIVE', label: 'Inactive', icon: PersonOffIcon },
] as const;
