import { prisma } from 'config/database.config';
import { emitToUsers } from 'core/emitter';
import { singleFlight } from 'config/cache.config';
import logger from 'util/logger.util';

const checklistRecipients = (assignerId: string, doerId: string) =>
    singleFlight(`checklists:socket:${assignerId}:${doerId}`, () =>
        prisma.employeePermission.findMany({
            where: {
                name: 'CHECKLISTS',
                employee: { deleted_at: null },
                OR: [{ employee_id: doerId }, { employee_id: assignerId, status: 'WRITE' }],
            },
            select: { employee_id: true },
        }),
    );

export async function emitChecklistEvent(assignerId: string, doerId: string, event: string, payload: unknown) {
    try {
        const recipients = await checklistRecipients(assignerId, doerId);
        emitToUsers(
            recipients.map(({ employee_id }) => employee_id),
            event,
            payload,
        );
    } catch (error) {
        logger.warn(`[Checklists] Could not broadcast ${event}: ${String(error)}`);
    }
}
