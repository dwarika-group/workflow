import { useEffect, type DependencyList } from 'react';
import { socket } from 'services/socketClient';
import type { ServerToClientEvents } from 'services/socketClient';

type SocketEventHandlers = { [E in keyof ServerToClientEvents]?: ServerToClientEvents[E] };

export function useSocketEvents(handlers: SocketEventHandlers, deps: DependencyList): void {
    useEffect(() => {
        const entries = Object.entries(handlers) as Array<
            [keyof ServerToClientEvents, ServerToClientEvents[keyof ServerToClientEvents]]
        >;
        entries.forEach(([event, handler]) => socket.on(event, handler));
        return () => {
            entries.forEach(([event, handler]) => socket.off(event, handler));
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);
}
