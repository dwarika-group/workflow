import { createContext, useContext, useMemo, useState, lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { usePreviewViewModel } from './PreviewProvider.viewmodel';
import type { PreviewActionsValue, PreviewContextValue } from './PreviewProvider.types';

const PreviewDialog = lazy(() => import('components/Dialog/PreviewDialog').then((m) => ({ default: m.PreviewDialog })));

const PreviewActionsContext = createContext<PreviewActionsValue | null>(null);
const PreviewOpenContext = createContext(false);

export function usePreviewActions(): PreviewActionsValue {
    const ctx = useContext(PreviewActionsContext);
    if (!ctx) throw new Error('usePreviewActions must be used within PreviewProvider');
    return ctx;
}

export function usePreviewContext(): PreviewContextValue {
    const actions = usePreviewActions();
    const isOpen = useContext(PreviewOpenContext);
    return useMemo(() => ({ ...actions, isOpen }), [actions, isOpen]);
}

export function PreviewProvider({ children }: { children: ReactNode }) {
    const {
        files,
        isOpen,
        confirmTarget,
        canRemove,
        removeDisabled,
        open,
        publish,
        withdraw,
        rekey,
        close,
        handleWheel,
        requestRemove,
        cancelRemove,
        confirmRemove,
        handleDownload,
    } = usePreviewViewModel();
    const actions = useMemo(() => ({ open, publish, withdraw, rekey, close }), [open, publish, withdraw, rekey, close]);

    const [everOpened, setEverOpened] = useState(isOpen);
    if (isOpen && !everOpened) setEverOpened(true);

    return (
        <PreviewActionsContext.Provider value={actions}>
            <PreviewOpenContext.Provider value={isOpen}>{children}</PreviewOpenContext.Provider>
            {everOpened && (
                <Suspense fallback={null}>
                    <PreviewDialog
                        isOpen={isOpen}
                        files={files}
                        canRemove={canRemove}
                        removeDisabled={removeDisabled}
                        confirmTarget={confirmTarget}
                        onClose={close}
                        onWheel={handleWheel}
                        onRequestRemove={requestRemove}
                        onCancelRemove={cancelRemove}
                        onConfirmRemove={confirmRemove}
                        onDownload={handleDownload}
                    />
                </Suspense>
            )}
        </PreviewActionsContext.Provider>
    );
}
