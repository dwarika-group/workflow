import type { Server as HttpServer } from 'http';
import { Server } from 'socket.io';
import { cookieValues, verifyAccess, verifyFirst } from 'util/token.util';
import logger from 'util/logger.util';
import { clientOrigin } from 'util/origin.util';

declare module 'socket.io' {
    interface Socket {
        userId?: string;
    }
}

const SOCKET_PATH = '/api/v1/ws';
const PUBLIC_NAMESPACE = '/public-forms';
const PUBLIC_FORM_ID = /^[cC][^\s:-]{8,63}$/;
const PUBLIC_FORM_ROOM = /^project:([^:]+):([^:]+)$/;

export interface PublicFormTarget {
    projectId: string;
    blueprintId: string;
}

export interface PublicFormMessage {
    event: string;
    data: unknown;
}

type PublicFormResolver = (target: PublicFormTarget, password: string | null) => Promise<PublicFormMessage | null>;

let io: Server | undefined;
let resolvePublicForm: PublicFormResolver | undefined;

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
            socket.userId = decoded.id;
            next();
        } catch {
            next(new Error('Authentication failed, please retry.'));
        }
    });

    io.on('connection', (socket) => {
        socket.join(`user:${socket.userId}`);
        logger.info(`[Socket] ${socket.id} connected → user:${socket.userId}`);

        socket.on('disconnect', (reason) => {
            logger.info(`[Socket] ${socket.id} disconnected (${reason})`);
        });
    });

    io.of(PUBLIC_NAMESPACE).on('connection', (socket) => {
        socket.on('join', async (payload: unknown) => {
            const target = parsePublicFormTarget(payload);
            if (!target) return;
            const password = parsePublicFormPassword(payload);
            socket.data.formPassword = password;
            socket.join(publicFormRoom(target.projectId, target.blueprintId));
            try {
                const message = await resolvePublicForm?.(target, password);
                if (message && socket.connected) socket.emit(message.event, message.data);
            } catch (error) {
                logger.warn(`[Socket] ${socket.id} public form sync failed: ${(error as Error).message}`);
            }
        });
    });

    return io;
};

export const getIo = (): Server | undefined => io;

export const getPublicNamespace = () => io?.of(PUBLIC_NAMESPACE);

export const publicFormRoom = (projectId: string, blueprintId: string): string => `project:${projectId}:${blueprintId}`;

export const parsePublicFormRoom = (room: string): PublicFormTarget | null => {
    const match = PUBLIC_FORM_ROOM.exec(room);
    return match ? { projectId: match[1]!, blueprintId: match[2]! } : null;
};
