import { lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { DialogInstances } from '../DialogInstances';
import { useDialog } from '../useDialog';
import type { FormSubmitTarget } from './FormSubmitDialog.types';
import { FormSubmitContext } from './FormSubmitProvider.context';

const FormSubmitDialog = lazy(() => import('./FormSubmitDialog'));

export function FormSubmitProvider({ children }: { children: ReactNode }) {
    const formDialog = useDialog<FormSubmitTarget>();
    const openForm = formDialog.open;
    return (
        <FormSubmitContext.Provider value={openForm}>
            {children}
            <DialogInstances of={formDialog}>
                {(target, { isOpen, close }) => (
                    <Suspense fallback={null}>
                        <FormSubmitDialog
                            {...target}
                            isOpen={isOpen}
                            onCancel={close}
                            onRestore={(initialData, initialFiles) =>
                                openForm({ ...target, initialData, initialFiles })
                            }
                        />
                    </Suspense>
                )}
            </DialogInstances>
        </FormSubmitContext.Provider>
    );
}
