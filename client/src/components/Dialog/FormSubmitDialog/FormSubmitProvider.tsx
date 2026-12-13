import { lazy, Suspense, useCallback, useState } from 'react';
import type { ReactNode } from 'react';
import type { FormSubmitTarget } from './FormSubmitDialog.types';
import { FormSubmitContext } from './FormSubmitProvider.context';

const FormSubmitDialog = lazy(() => import('./FormSubmitDialog'));

export function FormSubmitProvider({ children }: { children: ReactNode }) {
    const [draft, setDraft] = useState<{ target: FormSubmitTarget; revision: number } | null>(null);
    const openForm = useCallback((target: FormSubmitTarget) => {
        setDraft((current) => ({ target, revision: (current?.revision ?? 0) + 1 }));
    }, []);
    return (
        <FormSubmitContext.Provider value={openForm}>
            {children}
            {draft && (
                <Suspense fallback={null}>
                    <FormSubmitDialog
                        key={draft.revision}
                        {...draft.target}
                        isOpen
                        onCancel={() => setDraft(null)}
                        onRestore={(initialData, initialFiles) =>
                            openForm({ ...draft.target, initialData, initialFiles })
                        }
                    />
                </Suspense>
            )}
        </FormSubmitContext.Provider>
    );
}
