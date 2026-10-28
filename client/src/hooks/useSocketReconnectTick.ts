import { useEffect, useState } from 'react';
import { socket } from 'services/socketClient';

export function useSocketReconnectTick(): number {
    const [tick, setTick] = useState(0);
    useEffect(() => {
        const handler = () => setTick((t) => t + 1);
        socket.on('app:socket:reconnected', handler);
        return () => {
            socket.off('app:socket:reconnected', handler);
        };
    }, []);
    return tick;
}
