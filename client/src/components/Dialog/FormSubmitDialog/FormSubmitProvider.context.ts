import { createContext, useContext } from 'react';
import type { FormSubmitTarget } from './FormSubmitDialog.types';

export const FormSubmitContext = createContext<((target: FormSubmitTarget) => void) | null>(null);

export function useOpenFormSubmit() {
    const openForm = useContext(FormSubmitContext);
    if (!openForm) throw new Error('useOpenFormSubmit must be used within FormSubmitProvider');
    return openForm;
}
