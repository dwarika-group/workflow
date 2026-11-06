import { getIo, getPublicNamespace, parsePublicFormRoom, publicFormRoom } from './socket';
import type { PublicFormMessage, PublicFormTarget } from './socket';

export const emitToUser = (userId: string, event: string, data: unknown): void => {
    const io = getIo();
    if (!io) return;
    io.to(`user:${userId}`).emit(event, data);
};

export const emitToUsers = (userIds: string[], event: string, data: unknown): void => {
    const io = getIo();
    if (!io) return;
    const rooms = [...new Set(userIds)].map((userId) => `user:${userId}`);
    if (rooms.length === 0) return;
    io.to(rooms).emit(event, data);
};

export const emitToAll = (event: string, data: unknown): void => {
    const io = getIo();
    if (!io) return;
    io.emit(event, data);
};

export const emitToPublicProject = (projectId: string, blueprintId: string, event: string, data: unknown): void => {
    const ns = getPublicNamespace();
    if (!ns) return;
    ns.to(publicFormRoom(projectId, blueprintId)).emit(event, data);
};

export const emitToPublicProjectSockets = async (
    projectId: string,
    blueprintId: string,
    messageFor: (password: string | null) => PublicFormMessage,
): Promise<void> => {
    const ns = getPublicNamespace();
    if (!ns) return;
    const sockets = await ns.in(publicFormRoom(projectId, blueprintId)).fetchSockets();
    sockets.forEach((socket) => {
        const { event, data } = messageFor((socket.data as { formPassword?: string | null }).formPassword ?? null);
        socket.emit(event, data);
    });
};

export const listPublicFormTargets = (): PublicFormTarget[] => {
    const rooms = getPublicNamespace()?.adapter.rooms;
    if (!rooms) return [];
    return [...rooms.keys()].flatMap((room) => parsePublicFormRoom(room) ?? []);
};
