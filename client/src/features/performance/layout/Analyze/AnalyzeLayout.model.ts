import LeaderboardTabIcon from '@mui/icons-material/EmojiEventsTwoTone';
import DonutSmallIcon from '@mui/icons-material/DonutSmallTwoTone';
import InfoIcon from '@mui/icons-material/InfoTwoTone';
import RemoveCircleIcon from '@mui/icons-material/RemoveCircleTwoTone';

export const TABS = [
    { id: 'LEADERBOARD', label: 'Leaderboard', icon: LeaderboardTabIcon },
    { id: 'ANALYZE', label: 'Analyze', icon: DonutSmallIcon },
    { id: 'DETAILS', label: 'Details', icon: InfoIcon },
    { id: 'DISCREDITS', label: 'Discredits', icon: RemoveCircleIcon },
] as const;

export const genId = () =>
    typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export const tempDiscreditId = () => `temp_discredit_${genId()}`;

export const isTempDiscreditId = (id: string) => id.startsWith('temp_discredit_');

export const withCreatedDiscredit = <T extends { id: string; text: string; points: number }>(
    list: T[],
    created: T,
): T[] => {
    if (list.some((d) => d.id === created.id)) return list;
    const tempIndex = list.findIndex(
        (d) => isTempDiscreditId(d.id) && d.text === created.text && d.points === created.points,
    );
    return tempIndex === -1 ? [created, ...list] : list.map((d, i) => (i === tempIndex ? created : d));
};
