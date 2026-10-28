import type { ReactNode } from 'react';
import { useRowUnitBuilt } from './RowGate.viewmodel';

interface RowGateProps {
    unit: number;
    fallback?: ReactNode;
    children: ReactNode;
}

export function RowGate({ unit, fallback = null, children }: RowGateProps) {
    return useRowUnitBuilt(unit) ? children : fallback;
}
