import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import logger from 'util/logger.util';
import { register } from 'job/manager.job';
import { isZonedMidnightHour, zonedDateParts, toZonedDateKey, secondsUntilNextZonedMidnight } from 'util/timezone.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';
import { BIRTHDAY_GREETINGS, formatBirthdayGreeting } from './birthday.greetings';

const WISHED_KEY = (employeeId: string, dateKey: string) => `notification:birthday:${employeeId}:${dateKey}`;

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

export const run = async (): Promise<void> => {
    const now = new Date();
    const { month, day } = zonedDateParts(now);
    const dateKey = toZonedDateKey(now);
    const assignmentsKey = `notification:birthday:assignments:${dateKey}`;
    const greetingsKey = `notification:birthday:greetings:${dateKey}`;
    const organizationName = process.env.ORG_NAME?.trim();

    const employees = await prisma.employee.findMany({
        where: {
            deleted_at: null,
            birth_date: { not: null },
            settings: { some: { name: EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH, status: true } },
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
        try {
            const ttl = Math.max(1, secondsUntilNextZonedMidnight());
            const claimed = await redis.set(WISHED_KEY(emp.id, dateKey), '1', 'EX', ttl, 'NX');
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
                email: emp.email || undefined,
                phone: toWhatsappNumber(emp.phone_code, emp.phone),
                expiresInSeconds: ttl,
                text: formatBirthdayGreeting(emp.name, BIRTHDAY_GREETINGS[greetingIndex]!, organizationName),
            });
            if (!sent) await redis.del(WISHED_KEY(emp.id, dateKey));
        } catch (e) {
            logger.error(`[BirthdayJob] Failed to wish employee ${emp.id}: ${(e as Error).message}`);
        }
    }
};

export const start = (): void => {
    run().catch((e: Error) => logger.error(`[BirthdayJob] Run failed: ${e.message}`));
    register(() => {
        if (isZonedMidnightHour()) {
            run().catch((e: Error) => logger.error(`[BirthdayJob] Run failed: ${e.message}`));
        }
    });
};
