import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
    pendingUndo: 0,
    closeMain: vi.fn(),
    signout: vi.fn(),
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
    useAuthContext: () => ({ user: { id: 'employee' }, permissions: [], signout: fake.signout }),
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

describe('main menu signout', () => {
    it('keeps signout disabled while undoable changes are pending, including the callback', () => {
        fake.pendingUndo = 1;
        const value = session();
        expect(value.signoutDisabled).toBe(true);
        value.handleSignout();
        expect(fake.signout).not.toHaveBeenCalled();
        expect(fake.clearOperations).not.toHaveBeenCalled();
        expect(fake.closeMain).not.toHaveBeenCalled();
    });

    it('preserves drawer and module preferences while clearing session state on signout', () => {
        const value = session();
        expect(value.signoutDisabled).toBe(false);
        value.handleSignout();
        for (const fn of [fake.requestClear, fake.requestSessionWipe, fake.clearOperations, fake.signout]) {
            expect(fn).toHaveBeenCalledOnce();
        }
        expect(fake.closeMain).not.toHaveBeenCalled();
        expect(fake.navigate).not.toHaveBeenCalled();
        for (const setter of [fake.setEmployees, fake.setWeeks, fake.setHolidays, fake.setClosures, fake.setLeaves]) {
            expect(setter).toHaveBeenCalledWith([]);
        }
    });
});
