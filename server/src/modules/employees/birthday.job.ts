import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import logger from 'util/logger.util';
import { register } from 'job/manager.job';
import { isZonedMidnightHour, zonedDateParts, toZonedDateKey, secondsUntilNextZonedMidnight } from 'util/timezone.util';
import { enqueueNotification, toWhatsappNumber } from 'util/notification.util';
import { EMPLOYEE_SETTING_TYPE } from 'util/types.util';

const WISHED_KEY = (employeeId: string, dateKey: string) => `notification:birthday:${employeeId}:${dateKey}`;

export const run = async (): Promise<void> => {
    const { month, day } = zonedDateParts(new Date());
    const dateKey = toZonedDateKey(new Date());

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
            const claimed = await redis.set(
                WISHED_KEY(emp.id, dateKey),
                '1',
                'EX',
                secondsUntilNextZonedMidnight(),
                'NX',
            );
            if (!claimed) continue;

            const sent = await enqueueNotification({
                email: emp.email || undefined,
                phone: toWhatsappNumber(emp.phone_code, emp.phone),
                expiresInSeconds: secondsUntilNextZonedMidnight(),
                text: `Happy Birthday, ${emp.name}! Wishing you a wonderful year ahead from all of us at ${process.env.APP_NAME}.`,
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
