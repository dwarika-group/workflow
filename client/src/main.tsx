import '@fontsource/montserrat/400.css';
import '@fontsource/montserrat/700.css';
import './utils/dayjs';
import { StrictMode, Suspense, lazy, useState, useEffect } from 'react';
import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import GlobalStyles from '@mui/material/GlobalStyles';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import { light, dark, globalCss } from './config/theme';
import { LayoutProvider } from './providers/LayoutProvider';
import { AuthProvider, useAuthContext, useMyPermissions, hasModuleAccess } from './providers/AuthProvider';
import { EmployeeProvider } from './providers/EmployeeProvider';
import { MenuProvider } from './providers/MenuProvider';
import { NoteProvider } from './providers/NoteProvider';
import { useNavigationContext } from './routes/NavigationContext';
import type { ModuleId } from './routes/NavigationContext';
import { PublicFormPage } from './features/chainlists/public';
import { CalendarProvider } from './providers/CalendarProvider';
import { installTouchDrag } from './utils/touchDrag';

const ChecklistLayout = lazy(() => import('./features/checklists').then((m) => ({ default: m.ChecklistLayout })));
const ChainlistsLayout = lazy(() => import('./features/chainlists').then((m) => ({ default: m.ChainlistsLayout })));
const PipelinesLayout = lazy(() => import('./features/pipelines').then((m) => ({ default: m.PipelinesLayout })));
const AnalyzeLayout = lazy(() => import('./features/performance').then((m) => ({ default: m.AnalyzeLayout })));
const AttendanceLayout = lazy(() => import('./features/attendance').then((m) => ({ default: m.AttendanceLayout })));
const EmployeeLayout = lazy(() => import('./features/employees').then((m) => ({ default: m.EmployeeLayout })));
const BroadcastLayout = lazy(() => import('./features/broadcasts').then((m) => ({ default: m.BroadcastLayout })));
const TimetableLayout = lazy(() => import('./features/timetables').then((m) => ({ default: m.TimetableLayout })));
const GuidebookLayout = lazy(() => import('./features/guidebook').then((m) => ({ default: m.GuidebookLayout })));

installTouchDrag();

const colorSchemeMq = window.matchMedia('(prefers-color-scheme: dark)');

const pageSx = (visible: boolean) => ({
    display: visible ? 'flex' : 'none',
    flex: 1,
    flexDirection: 'column' as const,
    overflow: 'hidden',
    minWidth: 0,
});

const modulePlaceholder = (
    <Box sx={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress size={28} />
    </Box>
);

function Root() {
    const { page } = useNavigationContext();
    const { user } = useAuthContext();
    const myPermissions = useMyPermissions();
    const [visited, setVisited] = useState<Set<ModuleId>>(() => new Set([page]));

    if (!visited.has(page)) setVisited((prev) => (prev.has(page) ? prev : new Set(prev).add(page)));

    if (!user) return null;

    return (
        <LayoutProvider>
            {visited.has('CHECKLISTS') && (
                <Box sx={pageSx(page === 'CHECKLISTS')}>
                    {hasModuleAccess(myPermissions, 'CHECKLISTS') && (
                        <Suspense fallback={modulePlaceholder}>
                            <ChecklistLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('CHAINLISTS') && (
                <Box sx={pageSx(page === 'CHAINLISTS')}>
                    {hasModuleAccess(myPermissions, 'CHAINLISTS') && (
                        <Suspense fallback={modulePlaceholder}>
                            <ChainlistsLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('PIPELINES') && (
                <Box sx={pageSx(page === 'PIPELINES')}>
                    {hasModuleAccess(myPermissions, 'PIPELINES') && (
                        <Suspense fallback={modulePlaceholder}>
                            <PipelinesLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('PERFORMANCE') && (
                <Box sx={pageSx(page === 'PERFORMANCE')}>
                    {hasModuleAccess(myPermissions, 'PERFORMANCE') && (
                        <Suspense fallback={modulePlaceholder}>
                            <AnalyzeLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('ATTENDANCE') && (
                <Box sx={pageSx(page === 'ATTENDANCE')}>
                    {hasModuleAccess(myPermissions, 'ATTENDANCE') && (
                        <Suspense fallback={modulePlaceholder}>
                            <AttendanceLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('EMPLOYEES') && (
                <Box sx={pageSx(page === 'EMPLOYEES')}>
                    {hasModuleAccess(myPermissions, 'EMPLOYEES') && (
                        <Suspense fallback={modulePlaceholder}>
                            <EmployeeLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('BROADCASTS') && (
                <Box sx={pageSx(page === 'BROADCASTS')}>
                    {hasModuleAccess(myPermissions, 'BROADCASTS') && (
                        <Suspense fallback={modulePlaceholder}>
                            <BroadcastLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('TIMETABLES') && (
                <Box sx={pageSx(page === 'TIMETABLES')}>
                    {hasModuleAccess(myPermissions, 'TIMETABLES') && (
                        <Suspense fallback={modulePlaceholder}>
                            <TimetableLayout key={user?.id} />
                        </Suspense>
                    )}
                </Box>
            )}
            {visited.has('GUIDEBOOK') && (
                <Box sx={pageSx(page === 'GUIDEBOOK')}>
                    <Suspense fallback={modulePlaceholder}>
                        <GuidebookLayout key={user?.id} />
                    </Suspense>
                </Box>
            )}
        </LayoutProvider>
    );
}

function ThemedRoot({ children }: { children: ReactNode }) {
    const [isDark, setIsDark] = useState(colorSchemeMq.matches);

    useEffect(() => {
        const handler = (e: MediaQueryListEvent) => setIsDark(e.matches);
        colorSchemeMq.addEventListener('change', handler);
        return () => colorSchemeMq.removeEventListener('change', handler);
    }, []);

    return (
        <ThemeProvider theme={isDark ? dark : light}>
            <CssBaseline />
            <GlobalStyles styles={globalCss} />
            {children}
        </ThemeProvider>
    );
}

function AppRoot() {
    return (
        <ThemedRoot>
            <AuthProvider>
                <EmployeeProvider>
                    <CalendarProvider>
                        <MenuProvider>
                            <NoteProvider>
                                <Root />
                            </NoteProvider>
                        </MenuProvider>
                    </CalendarProvider>
                </EmployeeProvider>
            </AuthProvider>
        </ThemedRoot>
    );
}

interface PublicFormRoute {
    projectId: string;
    blueprintId: string;
}

function matchPublicFormRoute(pathname: string): PublicFormRoute | null {
    const shortMatch = pathname.match(/^\/form\/([^/]+)\/([^/]+)\/?$/);
    if (shortMatch) return { projectId: shortMatch[1]!, blueprintId: shortMatch[2]! };
    return null;
}

const publicFormRoute = matchPublicFormRoute(window.location.pathname);

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
}

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        {publicFormRoute ? (
            <ThemedRoot>
                <PublicFormPage projectId={publicFormRoute.projectId} blueprintId={publicFormRoute.blueprintId} />
            </ThemedRoot>
        ) : (
            <AppRoot />
        )}
    </StrictMode>,
);
