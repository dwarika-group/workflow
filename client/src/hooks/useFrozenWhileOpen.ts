import { useRef } from 'react';

export function useFrozenWhileOpen<T>(value: T, isOpen: boolean): T {
    const ref = useRef(value);
    // eslint-disable-next-line react-hooks/refs
    if (isOpen) ref.current = value;
    // eslint-disable-next-line react-hooks/refs
    return ref.current;
}
