import { createContext, useContext, useMemo, useState, lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { usePreviewViewModel } from './PreviewProvider.viewmodel';
import type { PreviewContextValue } from './PreviewProvider.types';

const PreviewDialog = lazy(() => import('components/Dialog/PreviewDialog').then((m) => ({ default: m.PreviewDialog })));

const PreviewContext = createContext<PreviewContextValue | null>(null);

export function usePreviewContext() {
    const ctx = useContext(PreviewContext);
    if (!ctx) throw new Error('usePreviewContext must be used within PreviewProvider');
    return ctx;
}

export function PreviewProvider({ children }: { children: ReactNode }) {
    const {
        files,
        isOpen,
        confirmTarget,
        onRemove,
        removeDisabled,
        open,
        update,
        close,
        handleWheel,
        requestRemove,
        cancelRemove,
        confirmRemove,
        handleDownload,
    } = usePreviewViewModel();
    const value = useMemo(() => ({ isOpen, open, update, close }), [isOpen, open, update, close]);

    const [everOpened, setEverOpened] = useState(isOpen);
    if (isOpen && !everOpened) setEverOpened(true);

    return (
        <PreviewContext.Provider value={value}>
            {children}
            {everOpened && (
                <Suspense fallback={null}>
                    <PreviewDialog
                        isOpen={isOpen}
                        files={files}
                        onRemove={onRemove}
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
        </PreviewContext.Provider>
    );
}
