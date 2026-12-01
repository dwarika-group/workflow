import { useState, useEffect, useRef } from 'react';
import type { TimelineDialogProps } from './TimelineDialog.types';

interface DirtySnapshot {
    projectId: string;
}

export function useTimelineDialogViewModel({
    isOpen,
    projects,
    initialProjectId,
    pendingIds,
    onSave,
}: Pick<TimelineDialogProps, 'isOpen' | 'projects' | 'initialProjectId' | 'pendingIds' | 'onSave'>) {
    const [projectId, setProjectId] = useState('');
    const [projectIdError, setProjectIdError] = useState(false);
    const initialRef = useRef<DirtySnapshot>({ projectId: '' });

    useEffect(() => {
        if (!isOpen) return;
        const remembered = projects.some((p) => p.id === initialProjectId) ? initialProjectId! : '';
        setProjectId(remembered);
        setProjectIdError(false);
        initialRef.current = { projectId: remembered };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const projectOptions = [...projects]
        .sort((a, b) => a.blueprint.name.localeCompare(b.blueprint.name))
        .map((p) => ({ label: p.name, value: p.id }));
    const blueprintNameByProjectId = new Map(projects.map((p) => [p.id, p.blueprint.name]));
    const projectGroupBy = (option: { label: string; value: string }) =>
        blueprintNameByProjectId.get(option.value) ?? '';

    const validSelection = projects.some((project) => project.id === projectId && !pendingIds?.has(projectId));

    const handleSave = () => {
        if (!validSelection) {
            setProjectIdError(true);
            return;
        }
        onSave({ project_id: projectId });
    };

    return {
        projectId,
        validSelection,
        setProjectId,
        projectIdError,
        setProjectIdError,
        projectOptions,
        projectGroupBy,
        initialRef,
        handleSave,
    };
}
