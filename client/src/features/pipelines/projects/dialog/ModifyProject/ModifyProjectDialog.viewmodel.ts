import { useState, useEffect, useRef } from 'react';
import { useDialogSourceSync } from 'components';
import type { Employee } from 'providers/EmployeeProvider';
import { flattenFieldErrors } from 'utils/fieldErrors';
import { NAME_MIN_CHARS, NAME_MAX_CHARS } from 'features/pipelines/projects/dialog/Project/ProjectDialog.model';
import type { ModifyProjectDialogProps, ProjectDoerMode } from './ModifyProjectDialog.types';

export function useModifyProjectDialogViewModel({
    isOpen,
    initialData,
    serverFieldErrors,
    onSave,
}: Pick<ModifyProjectDialogProps, 'isOpen' | 'initialData' | 'serverFieldErrors' | 'onSave'>) {
    const [name, setName] = useState('');
    const [nameError, setNameError] = useState(false);
    const [nameServerError, setNameServerError] = useState<string | undefined>(undefined);
    const [doerMode, setDoerMode] = useState<ProjectDoerMode>('EVERYONE');
    const [doerOptions, setDoerOptions] = useState<Employee[]>([]);
    const [doers, setDoersRaw] = useState<Employee[]>([]);
    const [doersError, setDoersError] = useState(false);

    const setDoers = (value: Employee[]) => {
        setDoersRaw(value);
        if (doersError) setDoersError(false);
    };

    const handleDoerModeChange = (value: ProjectDoerMode) => {
        setDoerMode(value);
        if (value === 'EVERYONE') setDoersError(false);
    };
    const initialRef = useRef<{
        name: string;
        doerMode: ProjectDoerMode;
        doerIds: string[];
    }>({
        name: '',
        doerMode: 'EVERYONE',
        doerIds: [],
    });

    const syncVersion = useDialogSourceSync({
        isOpen,
        source: {
            name: initialData?.name ?? '',
            doerMode: initialData?.doer_mode ?? 'EVERYONE',
            doerIds: [...(initialData?.doer_ids ?? [])].sort(),
            availableDoerIds: (initialData?.doers ?? []).map((d) => d.id).sort(),
        },
        isDirty: () =>
            name !== initialRef.current.name ||
            doerMode !== initialRef.current.doerMode ||
            JSON.stringify([...doers.map((d) => d.id)].sort()) !== JSON.stringify(initialRef.current.doerIds),
    });

    useEffect(() => {
        if (!isOpen) return;
        setNameError(false);
        setDoersError(false);
        const availableDoers = initialData?.doers ?? [];
        const doerMode = initialData?.doer_mode ?? 'EVERYONE';
        const doerIds = [...(initialData?.doer_ids ?? [])].sort();
        const initial = {
            name: initialData?.name ?? '',
            doerMode,
            doerIds,
        };
        initialRef.current = initial;
        setName(initial.name);
        setDoerMode(doerMode);
        setDoerOptions(availableDoers);
        setDoersRaw(availableDoers.filter((d) => doerIds.includes(d.id)));
        setNameServerError(flattenFieldErrors(serverFieldErrors).name);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, syncVersion]);

    const handleSave = () => {
        const trimmedName = name.trim();
        const nErr = trimmedName.length < NAME_MIN_CHARS || trimmedName.length > NAME_MAX_CHARS;
        const doErr = doerMode !== 'EVERYONE' && doers.length === 0;

        if (nErr || doErr) {
            setNameError(nErr);
            setDoersError(doErr);
            return;
        }
        onSave({
            name: trimmedName,
            doer_mode: doerMode,
            doer_ids: doers.map((d) => d.id),
        });
    };

    return {
        name,
        setName,
        nameError,
        setNameError,
        nameServerError,
        setNameServerError,
        doerMode,
        handleDoerModeChange,
        doerOptions,
        doers,
        setDoers,
        doersError,
        initialRef,
        handleSave,
    };
}
