import type { Server as HttpServer } from 'http';
import { Server, type Socket } from 'socket.io';
import { cookieValues, isCurrentSession, verifyAccess, verifyFirst } from 'util/token.util';
import logger from 'util/logger.util';
import { recordActivity } from 'modules/attendance/activity/activity.service';
import { clientOrigin } from 'util/origin.util';
import type { PublicFormNames, PublicFormResult } from 'modules/chainlists/timeline/timeline.types';

declare module 'socket.io' {
    interface Socket {
        userId?: string;
    }
}

const SOCKET_PATH = '/api/v1/ws';
const PUBLIC_NAMESPACE = '/public-forms';
const DEVICE_NAMESPACE = '/attendance-devices';
const PUBLIC_FORM_ID = /^[cC][^\s:-]{8,63}$/;
const PUBLIC_FORM_ROOM = /^project:([^:]+):([^:]+)$/;

export interface PublicFormTarget {
    projectId: string;
    blueprintId: string;
}

export const FORM_CHANGE_EVENT = 'forms:change';
export const DEVICE_MODIFY_EVENT = 'device:modify';

export type PublicFormMessage =
    { kind: 'form'; form: PublicFormResult } | { kind: 'locked'; names: PublicFormNames | null } | { kind: 'gone' };

type PublicFormResolver = (target: PublicFormTarget, password: string | null) => Promise<PublicFormMessage | null>;

export interface DeviceSocketIdentity {
    deviceId: string;
    pairingId: string;
    room: string;
    device: unknown;
}

type DeviceSocketVerifier = (token: string | null, deviceId: string) => Promise<DeviceSocketIdentity>;

export type PresenceKind = 'employee' | 'device';

type PresenceListener = (kind: PresenceKind, id: string) => void;

type SocketHandler = (socket: Socket) => void;

let io: Server | undefined;
let resolvePublicForm: PublicFormResolver | undefined;
let verifyDeviceSocket: DeviceSocketVerifier | undefined;
let presenceListener: PresenceListener | undefined;
const userSocketHandlers: SocketHandler[] = [];
const deviceSocketHandlers: SocketHandler[] = [];

export const onUserSocket = (handler: SocketHandler): void => {
    userSocketHandlers.push(handler);
};

export const onDeviceSocket = (handler: SocketHandler): void => {
    deviceSocketHandlers.push(handler);
};

export const setPresenceListener = (listener: PresenceListener): void => {
    presenceListener = listener;
};

const notifyPresence = (kind: PresenceKind, id: string): void => {
    try {
        presenceListener?.(kind, id);
    } catch (error) {
        logger.warn(`[Socket] Could not publish ${kind} presence: ${(error as Error).message}`);
    }
};

const roomSize = (namespace: string, room: string): number => io?.of(namespace).adapter.rooms.get(room)?.size ?? 0;

export const setDeviceSocketVerifier = (verifier: DeviceSocketVerifier): void => {
    verifyDeviceSocket = verifier;
};

const readSocketDeviceId = (socket: Socket): string | null => {
    const fromAuth = (socket.handshake.auth as { device_id?: unknown } | undefined)?.device_id;
    const value = fromAuth ?? socket.handshake.query.device_id;
    return typeof value === 'string' && value !== '' ? value : null;
};

const readSocketDeviceToken = (socket: Socket): string | null => {
    const fromAuth = (socket.handshake.auth as { token?: unknown } | undefined)?.token;
    if (typeof fromAuth === 'string' && fromAuth !== '') return fromAuth;
    return /^Bearer\s+(\S+)$/i.exec(socket.handshake.headers.authorization?.trim() ?? '')?.[1] ?? null;
};

export const setPublicFormResolver = (resolver: PublicFormResolver): void => {
    resolvePublicForm = resolver;
};

const parsePublicFormTarget = (payload: unknown): PublicFormTarget | null => {
    const { projectId, blueprintId } = (payload ?? {}) as { projectId?: unknown; blueprintId?: unknown };
    if (typeof projectId !== 'string' || !PUBLIC_FORM_ID.test(projectId)) return null;
    if (typeof blueprintId !== 'string' || !PUBLIC_FORM_ID.test(blueprintId)) return null;
    return { projectId, blueprintId };
};

const parsePublicFormPassword = (payload: unknown): string | null => {
    const { password } = (payload ?? {}) as { password?: unknown };
    return typeof password === 'string' && password !== '' ? password : null;
};

export const setup = (httpServer: HttpServer): Server => {
    io = new Server(httpServer, {
        path: SOCKET_PATH,
        cors: {
            origin: clientOrigin(),
            credentials: true,
        },
    });

    io.use(async (socket, next) => {
        try {
            const tokens = cookieValues(socket.handshake.headers.cookie, 'access');
            if (!tokens.length) return next(new Error('Authentication is required here.'));
            const { decoded } = await verifyFirst(tokens, verifyAccess);
            socket.userId = decoded.sub;
            socket.data.session = decoded;
            next();
        } catch {
            next(new Error('Authentication failed, please retry.'));
        }
    });

    io.on('connection', (socket) => {
        const userRoom = `user:${socket.userId}`;
        socket.join(userRoom);
        logger.info(`[Socket] ${socket.id} connected → ${userRoom}`);
        if (socket.userId && roomSize('/', userRoom) === 1) notifyPresence('employee', socket.userId);

        let watchedForm: string | undefined;
        socket.on('chainlists:form:watch', (payload: unknown) => {
            const target = parsePublicFormTarget(payload);
            if (payload !== null && !target) return;
            if (watchedForm) socket.leave(watchedForm);
            watchedForm = target ? publicFormRoom(target.projectId, target.blueprintId) : undefined;
            if (watchedForm) socket.join(watchedForm);
        });

        let lastUndo = -Infinity;
        socket.on('employees:lock-undo', async (ack: unknown) => {
            const respond = (ok: boolean) => {
                if (typeof ack === 'function') ack(ok);
            };
            const origin = socket.handshake.headers.origin;
            if (origin && origin !== clientOrigin()) return respond(false);
            const now = Date.now();
            if (now - lastUndo < 5_000) return respond(false);
            lastUndo = now;
            try {
                if (!socket.userId || !(await isCurrentSession(socket.data.session))) return respond(false);
                await recordActivity(socket.userId, true);
                respond(true);
            } catch (error) {
                logger.warn(`[Socket] Could not record lock undo: ${(error as Error).message}`);
                respond(false);
            }
        });

        socket.on('disconnect', (reason) => {
            logger.info(`[Socket] ${socket.id} disconnected (${reason})`);
            if (socket.userId && roomSize('/', userRoom) === 0) notifyPresence('employee', socket.userId);
        });
        userSocketHandlers.forEach((handler) => handler(socket));
    });

    const devices = io.of(DEVICE_NAMESPACE);
    devices.use(async (socket, next) => {
        const deviceId = readSocketDeviceId(socket);
        if (!verifyDeviceSocket || !deviceId) return next(new Error('Authentication is required here.'));
        try {
            socket.data.device = await verifyDeviceSocket(readSocketDeviceToken(socket), deviceId);
            next();
        } catch {
            next(new Error('Authentication failed, please retry.'));
        }
    });

    devices.on('connection', (socket) => {
        const { deviceId, room, device } = socket.data.device as DeviceSocketIdentity;
        socket.join(room);
        logger.info(`[Socket] ${socket.id} connected → ${room}`);
        socket.emit(DEVICE_MODIFY_EVENT, { device });
        if (roomSize(DEVICE_NAMESPACE, room) === 1) notifyPresence('device', deviceId);
        socket.on('disconnect', (reason) => {
            logger.info(`[Socket] ${socket.id} disconnected (${reason})`);
            if (roomSize(DEVICE_NAMESPACE, room) === 0) notifyPresence('device', deviceId);
        });
        deviceSocketHandlers.forEach((handler) => handler(socket));
    });

    io.of(PUBLIC_NAMESPACE).on('connection', (socket) => {
        let joinRevision = 0;
        let watchedForm: string | undefined;
        socket.on('join', async (payload: unknown) => {
            const target = parsePublicFormTarget(payload);
            if (!target) return;
            const password = parsePublicFormPassword(payload);
            socket.data.formPassword = password;
            const revision = ++joinRevision;
            const room = publicFormRoom(target.projectId, target.blueprintId);
            if (watchedForm && watchedForm !== room) socket.leave(watchedForm);
            watchedForm = room;
            socket.join(room);
            try {
                const message = await resolvePublicForm?.(target, password);
                if (message && socket.connected && revision === joinRevision) socket.emit(FORM_CHANGE_EVENT, message);
            } catch (error) {
                logger.warn(`[Socket] ${socket.id} public form sync failed: ${(error as Error).message}`);
            }
        });
    });

    return io;
};

export const getIo = (): Server | undefined => io;

export const disconnectSession = async (userId: string, sessionId: string): Promise<void> => {
    if (!io) return;
    const sockets = await io.in(`user:${userId}`).fetchSockets();
    for (const socket of sockets) {
        if ((socket.data.session as { sid?: string } | undefined)?.sid === sessionId) socket.disconnect(true);
    }
};

export const isEmployeeConnected = (employeeId: string): boolean => roomSize('/', `user:${employeeId}`) > 0;

export const isDeviceConnected = (room: string): boolean => roomSize(DEVICE_NAMESPACE, room) > 0;

export const userRoomSize = (room: string): number => roomSize('/', room);

export const getPublicNamespace = () => io?.of(PUBLIC_NAMESPACE);

export const getDeviceNamespace = () => io?.of(DEVICE_NAMESPACE);

export const publicFormRoom = (projectId: string, blueprintId: string): string => `project:${projectId}:${blueprintId}`;

export const parsePublicFormRoom = (room: string): PublicFormTarget | null => {
    const match = PUBLIC_FORM_ROOM.exec(room);
    return match ? { projectId: match[1]!, blueprintId: match[2]! } : null;
};
