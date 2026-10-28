import DonutSmallIcon from '@mui/icons-material/DonutSmallTwoTone';
import InfoIcon from '@mui/icons-material/InfoTwoTone';
import RemoveCircleIcon from '@mui/icons-material/RemoveCircleTwoTone';

export const TABS = [
    { id: 'ANALYZE', label: 'Analyze', icon: DonutSmallIcon },
    { id: 'DETAILS', label: 'Details', icon: InfoIcon },
    { id: 'DISCREDITS', label: 'Discredits', icon: RemoveCircleIcon },
] as const;

export const genId = () =>
    typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
