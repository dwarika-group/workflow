import { singleFlight } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { emitToUsers } from 'core/emitter';
import { getIo } from 'core/socket';
import logger from 'util/logger.util';
import type { ShapedBroadcast } from './broadcasts.types';

type BroadcastEvents = {
    'broadcasts:create': { broadcast: ShapedBroadcast };
    'broadcasts:send': { broadcast: ShapedBroadcast };
    'broadcasts:discontinue': { broadcast: ShapedBroadcast };
    'broadcasts:withdraw': { id: string };
};

export async function emitBroadcastEvent<Event extends keyof BroadcastEvents>(
    event: Event,
    payload: BroadcastEvents[Event],
): Promise<void> {
    const rooms = getIo()?.sockets.adapter.rooms;
    if (!rooms) return;
    const connected = [...rooms.keys()].flatMap((room) => (room.startsWith('user:') ? [room.slice(5)] : []));
    if (!connected.length) return;

    try {
        const recipients = await singleFlight('broadcasts:socket-audience', () =>
            prisma.employeePermission.findMany({
                where: {
                    name: 'BROADCASTS',
                    employee_id: { in: connected },
                    employee: { deleted_at: null },
                },
                select: { employee_id: true },
            }),
        );
        emitToUsers(
            recipients.map(({ employee_id }) => employee_id),
            event,
            payload,
        );
    } catch (error) {
        logger.warn(`[Broadcasts] Could not emit ${event}: ${(error as Error).message}`);
    }
}
