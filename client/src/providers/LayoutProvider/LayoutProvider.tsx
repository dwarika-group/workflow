import { createContext, useContext, useState, useCallback, lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useNavigationContext } from 'routes/NavigationContext';
import MainDrawerLayout from 'layouts/MainDrawerLayout';
import { ToastProvider } from 'providers/ToastProvider';
import { PreviewProvider } from 'providers/PreviewProvider';
import AppBarLayout from './AppBarLayout';
import { APPBAR_HEIGHT, APPBAR_HEIGHT_MOBILE } from './LayoutProvider.model';
import { useSearchViewModel, useResponsiveDrawers, useSessionSync } from './LayoutProvider.viewmodel';
import type { AppBarContextValue } from './LayoutProvider.types';

const NoteDrawerLayout = lazy(() => import('layouts/NoteDrawerLayout'));
const AccountPreviewDialog = lazy(() => import('./AccountPreviewDialog'));

const AppBarContext = createContext<AppBarContextValue | null>(null);

export function useSearchContext() {
    const ctx = useContext(AppBarContext);
    if (!ctx) throw new Error('useSearchContext must be used within LayoutProvider');
    return ctx;
}

export function LayoutProvider({ children }: { children: ReactNode }) {
    const { page } = useNavigationContext();
    const search = useSearchViewModel(page);
    const { logoutDisabled, handleLogout } = useSessionSync();
    const [accountOpen, setAccountOpen] = useState(false);
    const openAccount = useCallback(() => setAccountOpen(true), []);
    const closeAccount = useCallback(() => setAccountOpen(false), []);
    useResponsiveDrawers();

    return (
        <AppBarContext.Provider value={search}>
            <Box sx={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
                <AppBarLayout />
                <Box
                    sx={{
                        display: 'flex',
                        flex: 1,
                        overflow: 'hidden',
                        mt: { xs: `${APPBAR_HEIGHT_MOBILE}px`, sm: `${APPBAR_HEIGHT}px` },
                        height: {
                            xs: `calc(100dvh - ${APPBAR_HEIGHT_MOBILE}px)`,
                            sm: `calc(100dvh - ${APPBAR_HEIGHT}px)`,
                        },
                    }}
                >
                    <MainDrawerLayout onLogout={handleLogout} logoutDisabled={logoutDisabled} onAccount={openAccount} />
                    <ToastProvider>
                        <PreviewProvider>
                            <Box
                                component="main"
                                sx={{
                                    flex: 1,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    overflow: 'hidden',
                                    minWidth: 0,
                                }}
                            >
                                {children}
                            </Box>
                            {accountOpen && (
                                <Suspense fallback={null}>
                                    <AccountPreviewDialog onCancel={closeAccount} />
                                </Suspense>
                            )}
                        </PreviewProvider>
                        <Suspense fallback={null}>
                            <NoteDrawerLayout />
                        </Suspense>
                    </ToastProvider>
                </Box>
            </Box>
        </AppBarContext.Provider>
    );
}
