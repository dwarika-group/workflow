import { useState, useEffect, useRef } from 'react';
import type { WorkspaceDialogProps } from './WorkspaceDialog.types';

interface DirtySnapshot {
    blueprintId: string;
}

export function useWorkspaceDialogViewModel({
    isOpen,
    blueprints,
    initialBlueprintId,
    pendingIds,
    onSave,
}: Pick<WorkspaceDialogProps, 'isOpen' | 'blueprints' | 'initialBlueprintId' | 'pendingIds' | 'onSave'>) {
    const [blueprintId, setBlueprintId] = useState('');
    const [blueprintIdError, setBlueprintIdError] = useState(false);
    const initialRef = useRef<DirtySnapshot>({ blueprintId: '' });

    useEffect(() => {
        if (!isOpen) return;
        const remembered = blueprints.some((b) => b.id === initialBlueprintId) ? initialBlueprintId! : '';
        setBlueprintId(remembered);
        setBlueprintIdError(false);
        initialRef.current = { blueprintId: remembered };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const blueprintOptions = blueprints.map((b) => ({ label: b.name, value: b.id }));

    const validSelection = blueprints.some(
        (blueprint) => blueprint.id === blueprintId && !pendingIds?.has(blueprintId),
    );

    const handleSave = () => {
        if (!validSelection) {
            setBlueprintIdError(true);
            return;
        }
        onSave({ blueprint_id: blueprintId });
    };

    return {
        blueprintId,
        validSelection,
        setBlueprintId,
        blueprintIdError,
        setBlueprintIdError,
        blueprintOptions,
        initialRef,
        handleSave,
    };
}
