import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';
import { useCalendarViewModel } from './CalendarProvider.viewmodel';
import type { CalendarContextValue } from './CalendarProvider.types';

const CalendarContext = createContext<CalendarContextValue | null>(null);

export function useCalendarContext() {
    const ctx = useContext(CalendarContext);
    if (!ctx) throw new Error('useCalendarContext must be used within CalendarProvider');
    return ctx;
}

export function CalendarProvider({ children }: { children: ReactNode }) {
    const value = useCalendarViewModel();

    return <CalendarContext.Provider value={value}>{children}</CalendarContext.Provider>;
}
