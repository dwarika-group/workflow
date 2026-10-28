import { useState, useEffect, useRef } from 'react';
import { useDialogSourceSync } from 'components';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { NAME_MIN_CHARS, NAME_MAX_CHARS, DESCRIPTION_MIN_CHARS, DESCRIPTION_MAX_CHARS } from './BlueprintDialog.model';
import type { BlueprintDialogPayload, BlueprintDialogProps } from './BlueprintDialog.types';

export function useBlueprintDialogViewModel({
    isOpen,
    initialData,
    serverFieldErrors,
    onSave,
}: Pick<BlueprintDialogProps, 'isOpen' | 'initialData' | 'serverFieldErrors' | 'onSave'>) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [nameError, setNameError] = useState(false);
    const [descriptionError, setDescriptionError] = useState(false);
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const initialRef = useRef<BlueprintDialogPayload>({ name: '', description: '' });
    const syncVersion = useDialogSourceSync({
        isOpen,
        source: { name: initialData?.name ?? '', description: initialData?.description ?? '' },
        isDirty: () => name !== initialRef.current.name || description !== initialRef.current.description,
    });

    useEffect(() => {
        if (!isOpen) return;
        setNameError(false);
        setDescriptionError(false);
        const initial = { name: initialData?.name ?? '', description: initialData?.description ?? '' };
        initialRef.current = initial;
        setName(initial.name);
        setDescription(initial.description);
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
        const trimmedName = name.trim();
        const trimmedDescription = description.trim();
        const nErr = trimmedName.length < NAME_MIN_CHARS || trimmedName.length > NAME_MAX_CHARS;
        const dErr =
            trimmedDescription.length < DESCRIPTION_MIN_CHARS || trimmedDescription.length > DESCRIPTION_MAX_CHARS;
        if (nErr || dErr) {
            setNameError(nErr);
            setDescriptionError(dErr);
            return;
        }
        onSave({ name: trimmedName, description: trimmedDescription });
    };

    return {
        name,
        setName,
        description,
        setDescription,
        nameError,
        setNameError,
        descriptionError,
        setDescriptionError,
        fieldErrors,
        clearFieldError,
        initialRef,
        handleSave,
    };
}
