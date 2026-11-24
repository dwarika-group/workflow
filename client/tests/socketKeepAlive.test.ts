import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const fake = vi.hoisted(() => {
    type Handler = (...args: unknown[]) => void;
    const handlers = new Map<string, Set<Handler>>();
    const socket = {
        connected: false,
        active: false,
        connect: vi.fn(() => {
            socket.active = true;
        }),
        disconnect: vi.fn(() => {
            socket.active = false;
            socket.connected = false;
        }),
        on: (event: string, handler: Handler) => {
            if (!handlers.has(event)) handlers.set(event, new Set());
            handlers.get(event)!.add(handler);
        },
        off: (event: string, handler: Handler) => {
            handlers.get(event)?.delete(handler);
        },
    };
    const emit = (event: string, ...args: unknown[]) => handlers.get(event)?.forEach((h) => h(...args));
    const tokens = { triggerRefresh: vi.fn(), acquireToken: vi.fn(() => Promise.resolve(true)) };
    return { socket, handlers, emit, tokens };
});

vi.mock('services/socketClient', () => ({ socket: fake.socket }));
vi.mock('services/apiClient', () => ({ apiInterceptor: fake.tokens }));

import { keepSocketAlive, RECONNECT_DELAY_MAX_MS } from 'services/socketKeepAlive';

const { socket, tokens } = fake;

const connected = () => {
    socket.connected = true;
    socket.active = true;
    fake.emit('connect');
};
const signinRefused = () => {
    socket.connected = false;
    socket.active = false;
    fake.emit('connect_error', new Error('Authentication is required here.'));
};
const connectionDropped = () => {
    socket.connected = false;
    socket.active = true;
    fake.emit('disconnect', 'transport close');
    fake.emit('connect_error', new Error('websocket error'));
};
const closedByServer = () => {
    socket.connected = false;
    socket.active = false;
    fake.emit('disconnect', 'io server disconnect');
};
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

let stop: () => void;
const onReconnect = vi.fn();

beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('document', new EventTarget());
    vi.clearAllMocks();
    tokens.acquireToken.mockImplementation(() => Promise.resolve(true));
    fake.handlers.clear();
    socket.connected = false;
    socket.active = false;
    stop = keepSocketAlive(onReconnect);
});

afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

describe('keepSocketAlive', () => {
    it('connects straight away', () => {
        expect(socket.connect).toHaveBeenCalledTimes(1);
    });

    it('renews the signin and reconnects when the server refuses an expired one', async () => {
        connected();
        signinRefused();

        expect(tokens.triggerRefresh).toHaveBeenCalledTimes(1);
        await wait(0);
        expect(socket.connect).toHaveBeenCalledTimes(2);
    });

    it('waits for the renewed signin before reconnecting', async () => {
        let finishRenewal: (ok: boolean) => void = () => {};
        tokens.acquireToken.mockReturnValueOnce(new Promise((resolve) => (finishRenewal = resolve)));
        connected();
        signinRefused();

        await wait(5_000);
        expect(socket.connect).toHaveBeenCalledTimes(1);
        finishRenewal(true);
        await wait(0);
        expect(socket.connect).toHaveBeenCalledTimes(2);
    });

    it('leaves a dropped connection to the retries socket.io already makes', async () => {
        connected();
        connectionDropped();

        await wait(60_000);
        expect(tokens.triggerRefresh).not.toHaveBeenCalled();
        expect(socket.connect).toHaveBeenCalledTimes(1);
    });

    it('never gives up while the signin keeps being refused, pausing longer each time up to 30 seconds', async () => {
        connected();
        const pauses = [0, 1_000, 2_000, 4_000, 8_000, 16_000, RECONNECT_DELAY_MAX_MS, RECONNECT_DELAY_MAX_MS];

        for (const [attempt, pause] of pauses.entries()) {
            signinRefused();
            if (pause > 0) {
                await wait(pause - 1);
                expect(socket.connect).toHaveBeenCalledTimes(attempt + 1);
            }
            await wait(pause > 0 ? 1 : 0);
            expect(socket.connect).toHaveBeenCalledTimes(attempt + 2);
        }
        expect(tokens.triggerRefresh).toHaveBeenCalledTimes(pauses.length);
    });

    it('retries at once again after a connection gets through', async () => {
        connected();
        signinRefused();
        await wait(0);
        signinRefused();
        await wait(1_000);
        connected();

        signinRefused();
        await wait(0);
        expect(socket.connect).toHaveBeenCalledTimes(4);
    });

    it('stays down once the signin cannot be renewed, which signs the user out', async () => {
        tokens.acquireToken.mockResolvedValue(false);
        connected();
        signinRefused();

        await wait(60_000);
        expect(socket.connect).toHaveBeenCalledTimes(1);
    });

    it('reconnects when the server closes the connection itself', async () => {
        connected();
        closedByServer();

        await wait(0);
        expect(socket.connect).toHaveBeenCalledTimes(2);
    });

    it('tries again when the device comes back online or the tab is shown', async () => {
        tokens.acquireToken.mockResolvedValueOnce(false);
        connected();
        signinRefused();
        await wait(0);
        expect(socket.connect).toHaveBeenCalledTimes(1);

        window.dispatchEvent(new Event('online'));
        await wait(1_000);
        expect(socket.connect).toHaveBeenCalledTimes(2);

        socket.active = false;
        document.dispatchEvent(new Event('visibilitychange'));
        await wait(2_000);
        expect(socket.connect).toHaveBeenCalledTimes(3);
    });

    it('leaves a live connection alone when the device comes online or the tab is shown', async () => {
        connected();
        window.dispatchEvent(new Event('online'));
        document.dispatchEvent(new Event('visibilitychange'));

        await wait(60_000);
        expect(socket.connect).toHaveBeenCalledTimes(1);
    });

    it('asks the app to catch up after a reconnection, not after the first connection', async () => {
        connected();
        expect(onReconnect).not.toHaveBeenCalled();

        signinRefused();
        await wait(0);
        connected();
        expect(onReconnect).toHaveBeenCalledTimes(1);
    });

    it('stops for good, including a retry already planned, when the app stops it', async () => {
        connected();
        signinRefused();
        stop();
        stop = () => {};

        window.dispatchEvent(new Event('online'));
        await wait(60_000);
        expect(socket.connect).toHaveBeenCalledTimes(1);
        expect(socket.disconnect).toHaveBeenCalledTimes(1);
    });
});
