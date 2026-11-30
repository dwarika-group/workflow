import { prisma } from 'config/database.config';
import { REMINDER_CALENDAR_REVISION } from 'modules/checklists/reminder.constants';
import { redis, jitter, REDIS_TTL } from 'config/cache.config';
import { toZonedUTCDay, toZonedDateKey } from 'util/timezone.util';

const OFFICE_KEY = 'office:data';
const LEAVE_KEY = (employeeId: string) => `office:leaves:${employeeId}`;
const SCHEDULE_KEY = (employeeId: string) => `employee:schedule:${employeeId}`;
const TTL = REDIS_TTL;

const toDateStr = (d: string | number | Date) => new Date(d).toISOString().slice(0, 10);

interface OfficeData {
    closedWeekdays: Set<number>;
    closedDateReasons: Map<string, string>;
}

const loadOfficeData = async (): Promise<OfficeData> => {
    const cached = await redis.get(OFFICE_KEY);
    if (cached) {
        const { weekdays, dates } = JSON.parse(cached);
        return { closedWeekdays: new Set(weekdays), closedDateReasons: new Map(dates) };
    }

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

    await redis.set(
        OFFICE_KEY,
        JSON.stringify({
            weekdays: [...closedWeekdays],
            dates: [...closedDateReasons],
        }),
        'EX',
        jitter(TTL),
    );

    return { closedWeekdays, closedDateReasons };
};

const loadEmployeeLeaves = async (employeeId: string): Promise<Set<string>> => {
    const cached = await redis.get(LEAVE_KEY(employeeId));
    if (cached) return new Set(JSON.parse(cached));

    const leaves = await prisma.timetableLeave.findMany({
        where: { employee_id: employeeId, status: 'LEAVE' },
        select: { date: true },
    });

    const dates = new Set(leaves.map((l) => toDateStr(l.date)));
    await redis.set(LEAVE_KEY(employeeId), JSON.stringify([...dates]), 'EX', jitter(TTL));
    return dates;
};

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

export const loadSchedule = async (employeeId: string): Promise<EmployeeSchedule | null> => {
    const cached = await redis.get(SCHEDULE_KEY(employeeId));
    if (cached) return JSON.parse(cached);

    const row = await prisma.employee.findFirst({
        where: { id: employeeId, deleted_at: null },
        select: {
            name: true,
            phone_code: true,
            phone: true,
            email: true,
            start_time: true,
            working_hours: true,
        },
    });
    if (!row) return null;

    const emp: EmployeeSchedule = { ...row };

    await redis.set(SCHEDULE_KEY(employeeId), JSON.stringify(emp), 'EX', jitter(TTL));
    return emp;
};

export const isHolidayOrWeekClosed = async (
    date: string | number | Date,
): Promise<{ closed: boolean; reason: string | null }> => {
    const zonedWeekday = toZonedUTCDay(date).getUTCDay();
    const dateKey = toZonedDateKey(date);
    const start = new Date(`${dateKey}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);

    const [week, holiday] = await Promise.all([
        prisma.timetableWeek.findUnique({ where: { day: zonedWeekday }, select: { status: true } }),
        prisma.timetableHoliday.findFirst({
            where: { date: { gte: start, lt: end }, status: 'CLOSED' },
            select: { holiday_name: { select: { name: true } } },
        }),
    ]);

    if (week?.status === 'CLOSED') return { closed: true, reason: 'Weekend' };
    if (holiday) return { closed: true, reason: holiday.holiday_name.name };
    return { closed: false, reason: null };
};

export const invalidateOffice = (): Promise<number> => redis.del(OFFICE_KEY, REMINDER_CALENDAR_REVISION);
export const invalidateLeave = (employeeId: string): Promise<number> =>
    redis.del(LEAVE_KEY(employeeId), REMINDER_CALENDAR_REVISION);
export const invalidateSchedule = (employeeId: string): Promise<number> => redis.del(SCHEDULE_KEY(employeeId));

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
