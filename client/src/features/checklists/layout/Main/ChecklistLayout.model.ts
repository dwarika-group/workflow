import PendingIcon from '@mui/icons-material/PendingTwoTone';
import ChangeCircleIcon from '@mui/icons-material/ChangeCircleTwoTone';
import SwapHorizontalCircleIcon from '@mui/icons-material/SwapHorizontalCircleTwoTone';

export const TABS = [
    { id: 'UNPLANNED', label: 'Unplanned', kind: 'unplanned', icon: PendingIcon, hint: 'Search unplanned tasks…' },
    {
        id: 'REPEATING',
        label: 'Repeating',
        kind: 'repeating',
        icon: ChangeCircleIcon,
        hint: 'Search repeating tasks…',
    },
    {
        id: 'DELEGATED',
        label: 'Delegated',
        kind: 'delegated',
        icon: SwapHorizontalCircleIcon,
        hint: 'Search delegated tasks…',
    },
] as const;
