import { createContext, useContext, useMemo, Suspense } from 'react';
import { DialogInstances } from 'components/Dialog/DialogInstances';
import type { ReactNode } from 'react';
import { usePreviewViewModel } from './PreviewProvider.viewmodel';
import PreviewInstance from './PreviewInstance';
import type { PreviewActionsValue, PreviewContextValue } from './PreviewProvider.types';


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
    const { previewDialog, isOpen, viewerId, subscribe, open, publish, withdraw, rekey, close } = usePreviewViewModel();
    const actions = useMemo(() => ({ open, publish, withdraw, rekey, close }), [open, publish, withdraw, rekey, close]);

    return (
        <PreviewActionsContext.Provider value={actions}>
            <PreviewOpenContext.Provider value={isOpen}>{children}</PreviewOpenContext.Provider>
            <DialogInstances of={previewDialog}>
                {(data, { isOpen: instanceOpen, close: closeInstance }) => (
                    <Suspense fallback={null}>
                        <PreviewInstance
                            data={data}
                            isOpen={instanceOpen}
                            close={closeInstance}
                            viewerId={viewerId}
                            subscribe={subscribe}
                        />
                    </Suspense>
                )}
            </DialogInstances>
        </PreviewActionsContext.Provider>
    );
}
