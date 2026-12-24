import { prisma } from 'config/database.config';
import { toZonedUTCDay, toZonedDateKey, isWithinWorkingHours } from 'util/timezone.util';
import { dropCached, readCached } from 'util/cacheBuild.util';
import { LEAVE_CALENDAR_KEY, OFFICE_CALENDAR_KEY } from 'modules/timetables/timetables.constants';
import { EMPLOYEE_SCHEDULE_KEY } from 'modules/employees/employees.constants';

const toDateStr = (d: string | number | Date) => new Date(d).toISOString().slice(0, 10);

interface OfficeData {
    closedWeekdays: Set<number>;
    closedDateReasons: Map<string, string>;
}

interface StoredOfficeData {
    weekdays: number[];
    dates: [string, string][];
}

const buildOfficeData = async (): Promise<StoredOfficeData> => {
    const [weeks, holidays, closures] = await Promise.all([
        prisma.timetableWeek.findMany({ select: { day: true, status: true } }),
        prisma.timetableHoliday.findMany({
            select: { date: true, status: true, holiday_name: { select: { name: true } } },
        }),
        prisma.timetableClosure.findMany({ select: { date: true, status: true, note: true } }),
    ]);

    const closedWeekdays = new Set(weeks.filter((w) => w.status === 'CLOSED').map((w) => w.day));
    const closedDateReasons = new Map<string, string>();
    for (const h of holidays) {
        if (h.status !== 'CLOSED') continue;
        const dateStr = toDateStr(h.date);
        const existing = closedDateReasons.get(dateStr);
        closedDateReasons.set(dateStr, existing ? `${existing} / ${h.holiday_name.name}` : h.holiday_name.name);
    }
    for (const c of closures) {
        if (c.status === 'CLOSED') closedDateReasons.set(toDateStr(c.date), c.note);
    }

    return { weekdays: [...closedWeekdays], dates: [...closedDateReasons] };
};

const loadOfficeData = async (): Promise<OfficeData> => {
    const { weekdays, dates } = await readCached(OFFICE_CALENDAR_KEY, buildOfficeData);
    return { closedWeekdays: new Set(weekdays), closedDateReasons: new Map(dates) };
};

const loadEmployeeLeaves = async (employeeId: string): Promise<Set<string>> =>
    new Set(
        await readCached(LEAVE_CALENDAR_KEY(employeeId), async () => {
            const leaves = await prisma.timetableLeave.findMany({
                where: { employee_id: employeeId, status: 'LEAVE' },
                select: { date: true },
            });
            return [...new Set(leaves.map((l) => toDateStr(l.date)))];
        }),
    );

export interface Calendar {
    isOfficeClosed: (date: string | number | Date) => boolean;
    officeCloseReason: (date: string | number | Date) => string | null;
    isOnLeave: (employeeId: string, date: string | number | Date) => Promise<boolean>;
    nextAvailable: (from: string | number | Date, employeeId: string) => Promise<Date | null>;
    nextAvailableForAll: (from: string | number | Date, employeeIds: string[]) => Promise<Date | null>;
}

export const createCalendar = async (): Promise<Calendar> => {
    const { closedWeekdays, closedDateReasons } = await loadOfficeData();
    const leaveCache = new Map<string, Set<string>>();

    const officeCloseReason = (date: string | number | Date): string | null => {
        const zonedWeekday = toZonedUTCDay(date).getUTCDay();
        if (closedWeekdays.has(zonedWeekday)) return 'Weekend';
        return closedDateReasons.get(toZonedDateKey(date)) ?? null;
    };

    const isOfficeClosed = (date: string | number | Date): boolean => officeCloseReason(date) !== null;

    const isOnLeave = async (employeeId: string, date: string | number | Date): Promise<boolean> => {
        if (!leaveCache.has(employeeId)) {
            leaveCache.set(employeeId, await loadEmployeeLeaves(employeeId));
        }
        return leaveCache.get(employeeId)!.has(toZonedDateKey(date));
    };

    const nextAvailableForAll = async (from: string | number | Date, employeeIds: string[]): Promise<Date | null> => {
        const d = new Date(from);
        for (let i = 0; i < 365; i++) {
            if (!isOfficeClosed(d)) {
                const onLeave = await Promise.all(employeeIds.map((id) => isOnLeave(id, d)));
                if (!onLeave.some(Boolean)) return new Date(d);
            }
            d.setUTCDate(d.getUTCDate() + 1);
        }
        return null;
    };

    const nextAvailable = (from: string | number | Date, employeeId: string): Promise<Date | null> =>
        nextAvailableForAll(from, [employeeId]);

    return { isOfficeClosed, officeCloseReason, isOnLeave, nextAvailable, nextAvailableForAll };
};

export interface EmployeeSchedule {
    name: string;
    phone_code: string;
    phone: string;
    email: string | null;
    start_time: string | null;
    working_hours: number | null;
}

export const loadSchedule = (employeeId: string): Promise<EmployeeSchedule | null> =>
    readCached(
        EMPLOYEE_SCHEDULE_KEY(employeeId),
        (): Promise<EmployeeSchedule | null> =>
            prisma.employee.findFirst({
                where: { id: employeeId, deleted_at: null },
                select: {
                    name: true,
                    phone_code: true,
                    phone: true,
                    email: true,
                    start_time: true,
                    working_hours: true,
                },
            }),
        undefined,
        (schedule) => schedule !== null,
    );

export const isHolidayOrWeekClosed = async (date: Date): Promise<{ closed: boolean; reason: string | null }> => {
    const weekday = date.getUTCDay();
    const end = new Date(date);
    end.setUTCDate(end.getUTCDate() + 1);

    const [week, holiday] = await Promise.all([
        prisma.timetableWeek.findUnique({ where: { day: weekday }, select: { status: true } }),
        prisma.timetableHoliday.findFirst({
            where: { date: { gte: date, lt: end }, status: 'CLOSED' },
            select: { holiday_name: { select: { name: true } } },
        }),
    ]);

    if (week?.status === 'CLOSED') return { closed: true, reason: 'Weekend' };
    if (holiday) return { closed: true, reason: holiday.holiday_name.name };
    return { closed: false, reason: null };
};

export const invalidateOffice = (): Promise<void> => dropCached([OFFICE_CALENDAR_KEY]);
export const invalidateLeave = (employeeId: string): Promise<void> => dropCached([LEAVE_CALENDAR_KEY(employeeId)]);
export const invalidateSchedule = (employeeId: string): Promise<void> =>
    dropCached([EMPLOYEE_SCHEDULE_KEY(employeeId)]);

export interface HalfDays {
    officeHalfDay: boolean;
    halfDayLeaveIds: Set<string>;
}

export const loadHalfDays = async (day: Date): Promise<HalfDays> => {
    const [week, holiday, closure, leaves] = await Promise.all([
        prisma.timetableWeek.findFirst({ where: { day: day.getUTCDay(), status: 'HALF_DAY' }, select: { id: true } }),
        prisma.timetableHoliday.findFirst({ where: { date: day, status: 'HALF_DAY' }, select: { id: true } }),
        prisma.timetableClosure.findFirst({ where: { date: day, status: 'HALF_DAY' }, select: { id: true } }),
        prisma.timetableLeave.findMany({ where: { date: day, status: 'HALF_DAY' }, select: { employee_id: true } }),
    ]);
    return {
        officeHalfDay: !!(week || holiday || closure),
        halfDayLeaveIds: new Set(leaves.map((l) => l.employee_id)),
    };
};

export const dutyHoursToday = (employeeId: string, workingHours: number, halfDays: HalfDays): number =>
    halfDays.officeHalfDay || halfDays.halfDayLeaveIds.has(employeeId) ? workingHours / 2 : workingHours;

export interface DndCheck {
    officeClosed: boolean;
    isOnDuty: (
        employeeId: string,
        schedule: Pick<EmployeeSchedule, 'start_time' | 'working_hours'>,
    ) => Promise<boolean>;
}

export const createDndCheck = async (now: Date = new Date()): Promise<DndCheck> => {
    const today = toZonedUTCDay(now);
    const cal = await createCalendar();
    const officeClosed = cal.isOfficeClosed(today);
    const halfDays = officeClosed ? null : await loadHalfDays(today);
    return {
        officeClosed,
        isOnDuty: async (employeeId, { start_time, working_hours }) =>
            !!halfDays &&
            !!start_time &&
            !!working_hours &&
            isWithinWorkingHours(start_time, dutyHoursToday(employeeId, working_hours, halfDays), now) &&
            !(await cal.isOnLeave(employeeId, today)),
    };
};
