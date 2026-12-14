import type { TaskItemData } from 'features/checklists/series/Main/ChecklistItem.types';

export interface ChecklistRemarksDraft {
    key: number;
    task: TaskItemData;
    type: 'remarks' | 'postpone' | 'revision';
    values?: { remarks: string; date: string | null };
}

interface RemarksEdit {
    value: string;
    basedOn: string;
}

export function resolveRemarksEdit(saved: string, edit: RemarksEdit | null) {
    const pending =
        edit && edit.value !== saved && (edit.basedOn === saved || edit.value.trim() !== edit.basedOn) ? edit : null;
    return {
        value: pending?.value ?? saved,
        pending,
        savedRemarkChanged: !!pending && pending.basedOn !== saved,
    };
}

export function syncRemarksDraft(
    draft: ChecklistRemarksDraft | null,
    id: string,
    remarks: string | null,
    target: 'task' | 'repeating' = 'task',
): ChecklistRemarksDraft | null {
    if (!draft) return null;
    const { task } = draft;
    const matches = target === 'repeating' ? task.kind === 'repeating' && task.repeating_id === id : task.id === id;
    return matches && task.remarks !== remarks ? { ...draft, task: { ...task, remarks } } : draft;
}
