import { createContext, useContext, lazy, Suspense, useState } from 'react';
import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { useNavigationContext } from 'routes/NavigationContext';
import MainDrawerLayout from 'layouts/MainDrawerLayout';
import { useNoteDraft } from 'layouts/NoteDrawerLayout/NoteDrawerLayout.viewmodel';
import { ToastProvider, ToastViewport } from 'providers/ToastProvider';
import { PreviewProvider } from 'providers/PreviewProvider';
import AppBarLayout from './AppBarLayout';
import { APPBAR_HEIGHT, APPBAR_HEIGHT_MOBILE } from './LayoutProvider.model';
import { useSearchViewModel, useResponsiveDrawers, useSessionSync } from './LayoutProvider.viewmodel';
import type { AppBarContextValue } from './LayoutProvider.types';
import { useAccountPreview } from './useAccountPreview';
import { PinProvider, usePinContext } from 'providers/PinProvider';
import { useAuthContext } from 'providers/AuthProvider';
import { feedbackForm } from 'features/feedbacks/FeedbackForm.config';

const NoteDrawerLayout = lazy(() => import('layouts/NoteDrawerLayout'));
const FormSubmitDialog = lazy(() => import('components/Dialog/FormSubmitDialog/FormSubmitDialog'));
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
    const { signoutDisabled, handleSignout } = useSessionSync();
    const { user } = useAuthContext();
    const noteDraft = useNoteDraft();
    return (
        <PinProvider key={user?.id} onSignout={handleSignout} signoutDisabled={signoutDisabled}>
            <AppBarLayout />
            <LayoutShell noteDraft={noteDraft} onSignout={handleSignout} signoutDisabled={signoutDisabled}>
                {children}
            </LayoutShell>
            <ToastViewport />
        </PinProvider>
    );
}

function LayoutShell({
    children,
    noteDraft,
    onSignout,
    signoutDisabled,
}: {
    children: ReactNode;
    noteDraft: ReturnType<typeof useNoteDraft>;
    onSignout: () => void;
    signoutDisabled: boolean;
}) {
    const { employee, accountLoading, openAccount, closeAccount } = useAccountPreview();
    const pin = usePinContext();
    const [feedbackOpen, setFeedbackOpen] = useState(false);

    return (
        <Box
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100dvh',
                pt: 'env(safe-area-inset-top, 0px)',
            }}
        >
            {feedbackForm && feedbackOpen && (
                <Suspense fallback={null}>
                    <FormSubmitDialog
                        {...feedbackForm}
                        isOpen
                        title="Feedbacks"
                        onCancel={() => setFeedbackOpen(false)}
                    />
                </Suspense>
            )}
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
                    onSignout={onSignout}
                    signoutDisabled={signoutDisabled}
                    onAccount={openAccount}
                    accountLoading={accountLoading}
                    onFeedback={feedbackForm ? () => setFeedbackOpen(true) : undefined}
                    pinEnabled={pin.enabled}
                    offlineLock={pin.offlineLock}
                    onOfflineLockChange={pin.selectOfflineLock}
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
                    <NoteDrawerLayout draft={noteDraft} />
                </Suspense>
            </Box>
        </Box>
    );
}
