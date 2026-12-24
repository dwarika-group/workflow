import {
    api,
    apiCall,
    endpointPath,
    ApiEndpoint,
    throwOnFailure,
    toQueryString,
    writeResult,
} from 'services/apiClient';
import type { PaginationMeta } from 'utils/pagination';
import type { WeekItem, HolidayItem, ClosureItem, LeaveItem } from 'features/timetables/shared/utility/types';
import type { TimeOrder } from 'utils/sortOrder';

interface LeaveCascade {
    purgedLeaves: { id: string }[];
    convertedLeaves: LeaveItem[];
}
interface ClosureCascade {
    purgedClosures: { id: string }[];
}

interface WeeksPage {
    weeks: WeekItem[];
    pagination: PaginationMeta;
}
interface HolidaysPage {
    holidays: HolidayItem[];
    pagination: PaginationMeta;
}
interface ClosuresPage {
    closures: ClosureItem[];
    pagination: PaginationMeta;
}
interface LeavesPage {
    leaves: LeaveItem[];
    pagination: PaginationMeta;
}

interface ClosureDetails {
    note: string;
    date: string;
    status: 'HALF_DAY' | 'CLOSED';
}
interface CreateLeavePayload {
    employee_id: string;
    note: string;
    date: string;
    status: 'HALF_DAY' | 'LEAVE' | 'ON_DUTY';
}

interface GetListParams {
    page?: number;
    order?: TimeOrder;
    year?: number | 'Throughout';
}

const buildListParams = ({ page = 1, order = 'NEW', year }: GetListParams) => toQueryString({ year, page, order });

export const TimetableService = {
    async getWeeks(page = 1): Promise<WeeksPage> {
        const res = await api.get<WeeksPage>(
            `${endpointPath(ApiEndpoint.timetable.listWeeks)}?${toQueryString({ page })}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load weeks');
        return res.data;
    },

    async getHolidays(params: GetListParams = {}): Promise<HolidaysPage> {
        const res = await api.get<HolidaysPage>(
            `${endpointPath(ApiEndpoint.timetable.listHolidays)}?${buildListParams(params)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load holidays');
        return res.data;
    },

    async getClosures(params: GetListParams = {}): Promise<ClosuresPage> {
        const res = await api.get<ClosuresPage>(
            `${endpointPath(ApiEndpoint.timetable.listClosures)}?${buildListParams(params)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load closures');
        return res.data;
    },

    async getLeaves(params: GetListParams = {}): Promise<LeavesPage> {
        const res = await api.get<LeavesPage>(
            `${endpointPath(ApiEndpoint.timetable.listLeaves)}?${buildListParams(params)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load leaves');
        return res.data;
    },

    async createClosure(
        payloads: (ClosureDetails & { employee_id: string })[],
        optimisticIds: string[],
    ): Promise<({ closures: ClosureItem[] } & LeaveCascade) | null | undefined> {
        const res = await apiCall<{ closures: ClosureItem[] } & LeaveCascade>(ApiEndpoint.timetable.createClosure, {
            body: payloads,
            queueOnOffline: true,
            optimisticIds,
        });
        return writeResult(res, 'Failed to create closure');
    },

    async updateClosure(
        id: string,
        payload: ClosureDetails,
    ): Promise<({ closure: ClosureItem } & LeaveCascade) | null | undefined> {
        const res = await apiCall<{ closure: ClosureItem } & LeaveCascade>(ApiEndpoint.timetable.updateClosure, {
            body: payload,
            params: { id },
            queueOnOffline: true,
            optimisticIds: [id],
        });
        return writeResult(res, 'Failed to update closure');
    },

    async withdrawClosure(id: string): Promise<null | undefined> {
        const res = await apiCall<null>(ApiEndpoint.timetable.withdrawClosure, {
            params: { id },
            queueOnOffline: true,
            optimisticIds: [id],
        });
        return writeResult(res, 'Failed to remove closure');
    },

    async createLeave(
        payloads: CreateLeavePayload[],
        optimisticIds: string[],
    ): Promise<LeaveItem[] | null | undefined> {
        const res = await apiCall<LeaveItem[]>(ApiEndpoint.timetable.createLeave, {
            body: payloads,
            queueOnOffline: true,
            optimisticIds,
        });
        return writeResult(res, 'Failed to create leave');
    },

    async updateLeave(id: string, payload: CreateLeavePayload): Promise<LeaveItem | null | undefined> {
        const res = await apiCall<LeaveItem>(ApiEndpoint.timetable.updateLeave, {
            body: payload,
            params: { id },
            queueOnOffline: true,
            optimisticIds: [id],
        });
        return writeResult(res, 'Failed to update leave');
    },

    async withdrawLeave(id: string): Promise<null | undefined> {
        const res = await apiCall<null>(ApiEndpoint.timetable.withdrawLeave, {
            params: { id },
            queueOnOffline: true,
            optimisticIds: [id],
        });
        return writeResult(res, 'Failed to remove leave');
    },

    async updateWeek(
        day: number,
        status: 'OPEN' | 'HALF_DAY' | 'CLOSED',
    ): Promise<({ week: WeekItem } & LeaveCascade & ClosureCascade) | null | undefined> {
        const res = await apiCall<{ week: WeekItem } & LeaveCascade & ClosureCascade>(
            ApiEndpoint.timetable.updateWeek,
            {
                body: { status },
                params: { day: String(day) },
                queueOnOffline: true,
            },
        );
        return writeResult(res, 'Failed to update week day');
    },

    async updateHoliday(
        id: string,
        status: 'OPEN' | 'HALF_DAY' | 'CLOSED',
    ): Promise<({ holidays: HolidayItem[] } & LeaveCascade & ClosureCascade) | null | undefined> {
        const res = await apiCall<{ holidays: HolidayItem[] } & LeaveCascade & ClosureCascade>(
            ApiEndpoint.timetable.updateHoliday,
            {
                body: { status },
                params: { id },
                queueOnOffline: true,
                optimisticIds: [id],
            },
        );
        return writeResult(res, 'Failed to update holiday');
    },
};
