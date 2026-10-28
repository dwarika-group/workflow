import { useState } from 'react';

export function useConfirmAction<T>(action: (value: T) => void) {
    const [pending, setPending] = useState<{ value: T } | null>(null);

    return {
        pending,
        request: (value: T) => setPending({ value }),
        cancel: () => setPending(null),
        confirm: () => {
            if (pending) action(pending.value);
            setPending(null);
        },
    };
}
