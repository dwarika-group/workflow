import { useEffect, useState } from 'react';
import { PRESENCE_REFRESH_MS } from 'utils/presence';

export function usePresenceClock(): number {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const refresh = () => setNow(Date.now());
        const timer = window.setInterval(refresh, PRESENCE_REFRESH_MS);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);

    return now;
}
