import { useRef } from 'react';

const byContent = (_key: string, value: unknown) => {
    if (value instanceof Set) return { set: [...value] };
    if (value instanceof Map) return { map: [...value] };
    return value;
};

export function useStableValue<T>(value: T): T {
    const ref = useRef(value);
    const serialized = JSON.stringify(value, byContent);
    const serializedRef = useRef(serialized);
    // eslint-disable-next-line react-hooks/refs
    if (serializedRef.current !== serialized) {
        // eslint-disable-next-line react-hooks/refs
        serializedRef.current = serialized;
        // eslint-disable-next-line react-hooks/refs
        ref.current = value;
    }
    // eslint-disable-next-line react-hooks/refs
    return ref.current;
}
