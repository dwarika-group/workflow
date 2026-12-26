import { useEffect, useRef, useState } from 'react';
import { useDialogSourceSync } from 'components';
import { useEmployeeContext } from 'providers/EmployeeProvider';
import type { Employee } from 'providers/EmployeeProvider';
import { useToastContext } from 'providers/ToastProvider';
import { copyText } from 'utils/clipboard';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { storageFileLink } from 'features/storage/layout/Main/StorageLayout.model';
import {
    isShareDraftEdited,
    rebaseShareDraft,
    selectedEmployees,
    shareDraftOf,
    shareOptions,
} from './ShareDialog.model';
import type { ShareDialogDraft, ShareDialogProps } from './ShareDialog.types';

export function useShareDialogViewModel({
    isOpen,
    file,
    initialData,
    serverFieldErrors,
    onSave,
}: Pick<ShareDialogProps, 'isOpen' | 'file' | 'initialData' | 'serverFieldErrors' | 'onSave'>) {
    const { enqueue } = useToastContext();
    const { employees, getEmployeeById } = useEmployeeContext();
    const [draft, setDraft] = useState<ShareDialogDraft>(() => shareDraftOf(file));
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const initialRef = useRef<ShareDialogDraft>(shareDraftOf(file));
    useDialogSourceSync({
        isOpen,
        source: shareDraftOf(file),
        isDirty: () => isShareDraftEdited(draft, initialRef.current),
        onChange: (incoming, previous) => {
            setDraft((current) => rebaseShareDraft(current, previous, incoming));
            initialRef.current = incoming;
        },
    });

    useEffect(() => {
        if (!isOpen) return;
        const baseline = shareDraftOf(file);
        initialRef.current = baseline;
        setDraft(initialData ?? baseline);
        setFieldErrors(flattenFieldErrors(serverFieldErrors));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const [copiedFields, setCopiedFields] = useState<ReadonlySet<string>>(new Set());
    const copyTimers = useRef(new Map<string, number | null>());
    useEffect(() => {
        const timers = copyTimers.current;
        return () => {
            for (const timer of timers.values()) if (timer !== null) window.clearTimeout(timer);
            timers.clear();
        };
    }, []);

    const copyToClipboard = async (value: string, field: string) => {
        const timers = copyTimers.current;
        if (timers.has(field)) return;
        timers.set(field, null);
        const error = await copyText(value);
        if (error) {
            timers.delete(field);
            enqueue({ message: error });
            return;
        }
        if (!timers.has(field)) return;
        setCopiedFields((previous) => new Set(previous).add(field));
        timers.set(
            field,
            window.setTimeout(() => {
                timers.delete(field);
                setCopiedFields((previous) => new Set([...previous].filter((name) => name !== field)));
            }, 3000),
        );
    };

    const clearFieldError = (field: string) =>
        setFieldErrors((prev) => {
            if (!(field in prev)) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });

    const setSelected = (selected: Employee[]) => {
        setDraft((prev) => ({ ...prev, recipientIds: selected.map(({ id }) => id) }));
        clearFieldError('recipient_ids');
    };

    const setPublic = (isPublic: boolean) => setDraft((prev) => ({ ...prev, isPublic }));

    const handleSave = () => onSave({ public: draft.isPublic, recipient_ids: draft.recipientIds });

    return {
        draft,
        initialRef,
        fieldErrors,
        options: shareOptions(employees, file),
        selected: selectedEmployees(draft.recipientIds, getEmployeeById),
        setSelected,
        setPublic,
        link: storageFileLink(file.id),
        copiedFields,
        copyToClipboard,
        handleSave,
    };
}
