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

type DiscreditLike = { id: string; text: string; points: number; deductee_id?: string };

const isTempOf =
    <T extends DiscreditLike>(saved: T, swappable: ReadonlySet<string>) =>
    (item: T) =>
        swappable.has(item.id) &&
        item.deductee_id === saved.deductee_id &&
        item.text === saved.text &&
        item.points === saved.points;

export const withCreatedDiscredit = <T extends DiscreditLike>(
    list: T[],
    created: T,
    swappable: ReadonlySet<string> = new Set(),
): T[] => {
    if (list.some(({ id }) => id === created.id)) return list;
    const temp = list.find(isTempOf(created, swappable));
    return temp ? list.map((item) => (item === temp ? created : item)) : [created, ...list];
};

export const replaceDiscreditPage = <T extends DiscreditLike & { deductee_id: string }>(
    list: T[],
    deducteeId: string,
    incoming: T[],
    arrivals: ReadonlyMap<string, boolean>,
    swappable: ReadonlySet<string>,
): T[] => {
    const received = incoming.filter(({ id }) => arrivals.get(id) !== false);
    const receivedIds = new Set(received.map(({ id }) => id));
    const known = new Set(list.map(({ id }) => id));
    const claimed = new Set<string>();
    for (const saved of received) {
        if (known.has(saved.id)) continue;
        const temp = list.find((item) => !claimed.has(item.id) && isTempOf(saved, swappable)(item));
        if (temp) claimed.add(temp.id);
    }
    return [
        ...list.filter(
            (item) =>
                item.deductee_id !== deducteeId ||
                (!receivedIds.has(item.id) &&
                    !claimed.has(item.id) &&
                    (arrivals.get(item.id) === true || isTempDiscreditId(item.id))),
        ),
        ...received,
    ];
};

export const appendDiscreditPage = <T extends { id: string }>(
    list: T[],
    incoming: T[],
    arrivals: ReadonlyMap<string, boolean>,
): T[] => {
    const received = incoming.filter(({ id }) => arrivals.get(id) !== false);
    const receivedIds = new Set(received.map(({ id }) => id));
    return [...list.filter(({ id }) => !receivedIds.has(id)), ...received];
};
