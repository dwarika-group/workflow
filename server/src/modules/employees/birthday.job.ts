import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import logger from 'util/logger.util';
import { JOB_RETRY_MS, scheduleDailyAtMidnight } from 'job/manager.job';
import { nextZonedMidnight, zonedDateParts, toZonedDateKey } from 'util/timezone.util';
import { notificationSubject } from 'util/notificationSubject.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { BIRTHDAY_GREETINGS, formatBirthdayGreeting } from './birthday.greetings';
import { BIRTHDAY_ASSIGNMENTS_KEY, BIRTHDAY_GREETINGS_KEY, BIRTHDAY_WISHED_KEY } from './employees.constants';
import { orgName } from 'config/env.config';

// Draw from a shared daily pool so overlapping API machines cannot assign the same greeting.
const DRAW_GREETING = `
local assigned = redis.call('HGET', KEYS[1], ARGV[1])
if assigned then return tonumber(assigned) end
if redis.call('EXISTS', KEYS[2]) == 0 then
    for index = 0, tonumber(ARGV[2]) - 1 do
        redis.call('SADD', KEYS[2], index)
    end
    redis.call('EXPIRE', KEYS[2], ARGV[3])
end
local index = redis.call('SPOP', KEYS[2])
redis.call('HSET', KEYS[1], ARGV[1], index)
redis.call('EXPIRE', KEYS[1], ARGV[3])
return tonumber(index)`;

const run = async (): Promise<number> => {
    const now = new Date();
    const midnight = nextZonedMidnight(now).getTime();
    let nextAt = midnight;
    const { month, day } = zonedDateParts(now);
    const dateKey = toZonedDateKey(now);
    const assignmentsKey = BIRTHDAY_ASSIGNMENTS_KEY(dateKey);
    const greetingsKey = BIRTHDAY_GREETINGS_KEY(dateKey);
    const organizationName = orgName();

    const employees = await prisma.employee.findMany({
        where: {
            deleted_at: null,
            birth_date: { not: null },
            settings: { none: { name: EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH, status: false } },
        },
        select: {
            id: true,
            name: true,
            email: true,
            phone_code: true,
            phone: true,
            birth_date: true,
        },
    });

    const birthdays = employees.filter(
        (e) => e.birth_date && e.birth_date.getUTCMonth() + 1 === month && e.birth_date.getUTCDate() === day,
    );

    for (const emp of birthdays) {
        const remaining = midnight - Date.now();
        if (remaining <= 0) break;
        const ttl = Math.ceil(remaining / 1000);
        const key = BIRTHDAY_WISHED_KEY(emp.id, dateKey);
        let claimed = false;

        try {
            claimed = Boolean(await redis.set(key, '1', 'EX', ttl, 'NX'));
            if (!claimed) continue;

            const greetingIndex = (await redis.eval(
                DRAW_GREETING,
                2,
                assignmentsKey,
                greetingsKey,
                emp.id,
                BIRTHDAY_GREETINGS.length,
                ttl,
            )) as number;
            const sent = await enqueueNotification({
                subject: notificationSubject('Happy Birthday'),
                email: emp.email || undefined,
                phone: toWhatsappNumber(emp.phone_code, emp.phone),
                expiresInSeconds: ttl,
                text: formatBirthdayGreeting(emp.name, BIRTHDAY_GREETINGS[greetingIndex]!, organizationName),
            });
            if (!sent) await redis.del(key);
        } catch (e) {
            nextAt = Math.min(nextAt, Date.now() + JOB_RETRY_MS);
            logger.error(`[BirthdayJob] Failed to wish employee ${emp.id}: ${(e as Error).message}`);
            if (claimed) {
                await redis.del(key).catch((error: Error) => {
                    logger.error(`[BirthdayJob] Could not release claim for ${emp.id}: ${error.message}`);
                });
            }
        }
    }
    return nextAt;
};

export const start = scheduleDailyAtMidnight(run, (error) => {
    logger.error(`[BirthdayJob] Run failed: ${(error as Error).message}`);
});
