import { prisma } from 'config/database.config';
import { singleFlight } from 'config/cache.config';
import { emitToUsers } from 'core/emitter';
import { getIo } from 'core/socket';
import logger from 'util/logger.util';

export async function emitPerformanceEvent(employeeId: string, event: string, data: unknown): Promise<void> {
    const rooms = getIo()?.sockets.adapter.rooms;
    if (!rooms) return;
    const prefix = 'user:';
    const connected = [...rooms.keys()]
        .filter((room) => room.startsWith(prefix))
        .map((room) => room.slice(prefix.length));
    if (connected.length === 0) return;
    try {
        const recipients = await singleFlight(`performance:socket-audience:${employeeId}`, () =>
            prisma.employeePermission.findMany({
                where: {
                    name: 'PERFORMANCE',
                    employee_id: { in: connected },
                    employee: { deleted_at: null },
                    OR: [{ status: 'WRITE' }, { employee_id: employeeId }],
                },
                select: { employee_id: true },
            }),
        );
        emitToUsers(
            recipients.map(({ employee_id }) => employee_id),
            event,
            data,
        );
    } catch (error) {
        logger.warn(`[Performance] Could not broadcast ${event}: ${(error as Error).message}`);
    }
}
