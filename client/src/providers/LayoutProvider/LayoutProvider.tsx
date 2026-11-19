import { createContext, useContext, lazy, Suspense } from 'react';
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
import { useAccountPreview } from './useAccountPreview';
import { PinProvider, usePinContext } from 'providers/PinProvider';
import { useAuthContext } from 'providers/AuthProvider';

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
    useResponsiveDrawers();

    return (
        <AppBarContext.Provider value={search}>
            <ToastProvider>
                <LayoutContent>{children}</LayoutContent>
            </ToastProvider>
        </AppBarContext.Provider>
    );
}

function LayoutContent({ children }: { children: ReactNode }) {
    const { logoutDisabled, handleLogout } = useSessionSync();
    const { user } = useAuthContext();
    return (
        <PinProvider key={user?.id} onLogout={handleLogout} logoutDisabled={logoutDisabled}>
            <LayoutShell onLogout={handleLogout} logoutDisabled={logoutDisabled}>
                {children}
            </LayoutShell>
        </PinProvider>
    );
}

function LayoutShell({
    children,
    onLogout,
    logoutDisabled,
}: {
    children: ReactNode;
    onLogout: () => void;
    logoutDisabled: boolean;
}) {
    const { employee, accountLoading, openAccount, closeAccount } = useAccountPreview();
    const pin = usePinContext();

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100dvh',
                pt: 'env(safe-area-inset-top, 0px)',
                pb: 'env(safe-area-inset-bottom, 0px)',
            }}
        >
            <AppBarLayout />
            <Box
                sx={{
                    display: 'flex',
                    flex: 1,
                    overflow: 'hidden',
                    mt: { xs: `${APPBAR_HEIGHT_MOBILE}px`, sm: `${APPBAR_HEIGHT}px` },
                    minHeight: 0,
                }}
            >
                <MainDrawerLayout
                    onLogout={onLogout}
                    logoutDisabled={logoutDisabled}
                    onAccount={openAccount}
                    accountLoading={accountLoading}
                    pinEnabled={pin.enabled}
                    onLock={pin.lock}
                    onPinChange={pin.change}
                    onPinRemove={pin.remove}
                />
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
                    {employee && (
                        <Suspense fallback={null}>
                            <AccountPreviewDialog employee={employee} onCancel={closeAccount} />
                        </Suspense>
                    )}
                </PreviewProvider>
                <Suspense fallback={null}>
                    <NoteDrawerLayout />
                </Suspense>
            </Box>
        </Box>
    );
}
