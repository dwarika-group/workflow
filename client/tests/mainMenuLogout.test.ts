import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
    pendingUndo: 0,
    closeMain: vi.fn(),
    logout: vi.fn(),
    navigate: vi.fn(),
    setEmployees: vi.fn(),
    setWeeks: vi.fn(),
    setHolidays: vi.fn(),
    setClosures: vi.fn(),
    setLeaves: vi.fn(),
    clearOperations: vi.fn(),
    requestClear: vi.fn(),
    requestSessionWipe: vi.fn(),
}));

vi.mock('providers/AuthProvider', () => ({
    useAuthContext: () => ({ user: { id: 'employee' }, permissions: [], logout: fake.logout }),
}));
vi.mock('providers/EmployeeProvider', () => ({ useEmployeeContext: () => ({ setEmployees: fake.setEmployees }) }));
vi.mock('providers/CalendarProvider', () => ({
    useCalendarContext: () => ({
        setWeeks: fake.setWeeks,
        setHolidays: fake.setHolidays,
        setClosures: fake.setClosures,
        setLeaves: fake.setLeaves,
    }),
}));
vi.mock('routes/NavigationContext', () => ({ useNavigationContext: () => ({ navigate: fake.navigate }) }));
vi.mock('providers/MenuProvider', () => ({ useMenuContext: () => ({ close: fake.closeMain }) }));
vi.mock('providers/NoteProvider', () => ({ useNoteContext: () => ({}) }));
vi.mock('hooks/useResponsive', () => ({ useIsDesktop: () => false }));
vi.mock('services/EmployeeService', () => ({ EmployeeService: {} }));
vi.mock('services/socketClient', () => ({ socket: {} }));
vi.mock('hooks/useSearchHistory', () => ({}));
vi.mock('services/apiClient', () => ({
    apiInterceptor: {},
    operationQueue: { clear: fake.clearOperations },
    queueSignal: {
        get: () => fake.pendingUndo,
        requestClear: fake.requestClear,
        requestSessionWipe: fake.requestSessionWipe,
    },
}));

import { useSessionSync } from 'providers/LayoutProvider/LayoutProvider.viewmodel';

function session() {
    const capture = vi.fn<(value: ReturnType<typeof useSessionSync>) => void>();
    function Probe() {
        capture(useSessionSync());
        return null;
    }
    renderToStaticMarkup(createElement(Probe));
    return capture.mock.calls[0]![0];
}

beforeEach(() => {
    vi.clearAllMocks();
    fake.pendingUndo = 0;
});

describe('main menu logout', () => {
    it('keeps logout disabled while undoable changes are pending, including the callback', () => {
        fake.pendingUndo = 1;
        const value = session();
        expect(value.logoutDisabled).toBe(true);
        value.handleLogout();
        expect(fake.logout).not.toHaveBeenCalled();
        expect(fake.clearOperations).not.toHaveBeenCalled();
        expect(fake.closeMain).not.toHaveBeenCalled();
    });

    it('closes the menu and keeps the complete session cleanup when logging out from its new location', () => {
        const value = session();
        expect(value.logoutDisabled).toBe(false);
        value.handleLogout();
        for (const fn of [
            fake.closeMain,
            fake.requestClear,
            fake.requestSessionWipe,
            fake.clearOperations,
            fake.logout,
        ]) {
            expect(fn).toHaveBeenCalledOnce();
        }
        expect(fake.navigate).toHaveBeenCalledWith('CHECKLISTS');
        for (const setter of [fake.setEmployees, fake.setWeeks, fake.setHolidays, fake.setClosures, fake.setLeaves]) {
            expect(setter).toHaveBeenCalledWith([]);
        }
    });
});
