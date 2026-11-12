import type { ClosureItem, DayStatus, LeaveItem } from './types';

export interface OfficeDayCascade {
    purgedLeaves: LeaveItem[];
    convertedLeaves: { before: LeaveItem; after: LeaveItem }[];
    purgedClosures: ClosureItem[];
}

interface OfficeDayRecords {
    leaves: LeaveItem[];
    closures: ClosureItem[];
}

const isSaved = ({ id }: { id: string }) => !id.startsWith('temp_');

export const previewOfficeDayCascade = (
    { leaves, closures }: OfficeDayRecords,
    statusOn: (date: string) => DayStatus | undefined,
    today: string,
): OfficeDayCascade => {
    const closingStatus = (date: string) => (date < today ? undefined : statusOn(date));
    const purgedLeaves: LeaveItem[] = [];
    const convertedLeaves: OfficeDayCascade['convertedLeaves'] = [];
    for (const leave of leaves.filter(isSaved)) {
        const status = closingStatus(leave.date);
        if (status === 'CLOSED' && leave.status !== 'ON_DUTY') purgedLeaves.push(leave);
        if (status === 'HALF_DAY' && leave.status === 'HALF_DAY') purgedLeaves.push(leave);
        if (status === 'HALF_DAY' && leave.status === 'LEAVE') {
            convertedLeaves.push({ before: leave, after: { ...leave, status: 'HALF_DAY' } });
        }
    }
    const purgedClosures = closures.filter(isSaved).filter((closure) => {
        const status = closingStatus(closure.date);
        return status === 'CLOSED' || (status === 'HALF_DAY' && closure.status === 'HALF_DAY');
    });
    return { purgedLeaves, convertedLeaves, purgedClosures };
};
