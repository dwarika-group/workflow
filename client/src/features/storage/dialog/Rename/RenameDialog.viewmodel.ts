import { useState, useEffect, useRef } from 'react';
import { useDialogSourceSync } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { isValidFileName } from './RenameDialog.model';
import type { RenameDialogProps } from './RenameDialog.types';

export function useRenameDialogViewModel({
    isOpen,
    initialName,
    serverFieldErrors,
    onSave,
}: Pick<RenameDialogProps, 'isOpen' | 'initialName' | 'serverFieldErrors' | 'onSave'>) {
    const [name, setName] = useState('');
    const [nameError, setNameError] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const initialRef = useRef({ name: '' });
    const syncVersion = useDialogSourceSync({
        isOpen,
        source: { name: initialName },
        isDirty: () => name !== initialRef.current.name,
    });

    useEffect(() => {
        if (!isOpen) return;
        setNameError(false);
        initialRef.current = { name: initialName };
        setName(initialName);
        setFieldErrors(flattenFieldErrors(serverFieldErrors));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const clearFieldError = (field: string) =>
        setFieldErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const handleSave = () => {
        if (!isValidFileName(name)) {
            setNameError(true);
            return;
        }
        onSave(name.trim());
    };

    return { name, setName, nameError, setNameError, fieldErrors, clearFieldError, initialRef, handleSave };
}
