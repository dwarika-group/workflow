import LeaderboardTabIcon from '@mui/icons-material/StarsTwoTone';
import DonutSmallIcon from '@mui/icons-material/DonutSmallTwoTone';
import InfoIcon from '@mui/icons-material/InfoTwoTone';
import RemoveCircleIcon from '@mui/icons-material/RemoveCircleTwoTone';

export const TABS = [
    { id: 'LEADERBOARD', label: 'Leaderboard', icon: LeaderboardTabIcon },
    { id: 'ANALYZE', label: 'Analyze', icon: DonutSmallIcon },
    { id: 'DISPUTES', label: 'Disputes', icon: InfoIcon },
    { id: 'DISCREDITS', label: 'Discredits', icon: RemoveCircleIcon },
] as const;

export const genId = () =>
    typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export const tempDiscreditId = () => `temp_discredit_${genId()}`;

export const isTempDiscreditId = (id: string) => id.startsWith('temp_discredit_');

export const withCreatedDiscredit = <T extends { id: string }>(list: T[], created: T): T[] =>
    list.some(({ id }) => id === created.id) ? list : [created, ...list];
