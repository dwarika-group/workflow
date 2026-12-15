import { describe, it, expect, afterEach } from 'vitest';
import {
    getRemovedFiles,
    isFileRemoved,
    queueFileRemoval,
    restoreRemovedFile,
    subscribeRemovedFiles,
    withoutRemovedAttachments,
    withoutRemovedFormFiles,
} from 'features/chainlists/shared/utility/removedFiles';
import { withoutRemovedRowFiles } from 'features/chainlists/timeline/series/TimelineView.model';
import { withoutRemovedTaskFiles } from 'features/chainlists/workspace/series/WorkspaceView.model';
import type { EnqueueOptions } from 'providers/ToastProvider/ToastProvider.types';
import type { RowFormField, TaskAttachment } from 'features/chainlists/shared/series/Task.types';
import type { TaskPoint, TaskRow } from 'features/chainlists/timeline/series/TimelineView.types';
import type { WorkspaceTask } from 'features/chainlists/workspace/series/WorkspaceView.types';

afterEach(() => [...getRemovedFiles()].forEach(restoreRemovedFile));

const attachments: TaskAttachment[] = [
    { type: 'location', lat: 1, lng: 2 },
    { type: 'photo', url: 'p1' },
    { type: 'document', url: 'd1' },
];
const formData: RowFormField[] = [
    { type: 'text', label: 'Name', data: 'Asha' },
    { type: 'photos', label: 'Photos', data: ['f1', 'f2'] },
];

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const toasts = () => {
    const queued: EnqueueOptions[] = [];
    return { queued, enqueue: (options: EnqueueOptions) => (queued.push(options), () => {}) };
};

describe('hiding removed files', () => {
    it('keeps the same lists when nothing is removed', () => {
        const removed = new Set(['elsewhere']);
        expect(withoutRemovedAttachments(attachments, removed, 'project')).toBe(attachments);
        expect(withoutRemovedFormFiles(formData, removed, 'project')).toBe(formData);
    });

    it('hides removed step files but keeps the location', () => {
        expect(withoutRemovedAttachments(attachments, new Set(['p1']), 'project')).toEqual([
            attachments[0],
            attachments[2],
        ]);
    });

    it('hides removed entry photos and keeps other fields', () => {
        expect(withoutRemovedFormFiles(formData, new Set(['f1']), 'project')).toEqual([
            formData[0],
            { type: 'photos', label: 'Photos', data: ['f2'] },
        ]);
    });

    it('rebuilds only the timeline rows that lost a file', () => {
        const point = { id: 't1', attachments } as TaskPoint;
        const untouched = { id: 'r2', form_data: [], points: [{ id: 't2', attachments: [] }] } as unknown as TaskRow;
        const touched = { id: 'r1', form_data: formData, points: [point] } as unknown as TaskRow;
        const [next, same] = withoutRemovedRowFiles([touched, untouched], new Set(['p1', 'f2']), 'project');
        expect(same).toBe(untouched);
        expect(next!.points[0]!.attachments).toEqual([attachments[0], attachments[2]]);
        expect(next!.form_data[1]!.data).toEqual(['f1']);
    });

    it('rebuilds only the workspace tasks that lost a file', () => {
        const task = { id: 't1', attachments, form_data: formData } as WorkspaceTask;
        const other = { id: 't2', attachments: [], form_data: [] } as unknown as WorkspaceTask;
        const [next, same] = withoutRemovedTaskFiles([task, other], new Set(['d1']));
        expect(same).toBe(other);
        expect(next!.attachments).toEqual([attachments[0], attachments[1]]);
        expect(next!.form_data).toBe(formData);
    });
});

describe('removing files one after another', () => {
    it('hides each file at once and keeps every earlier one hidden', () => {
        const { queued, enqueue } = toasts();
        ['p1', 'p2', 'p3'].forEach((url) =>
            queueFileRemoval({
                ownerId: null,
                targetId: 'task',
                url,
                type: 'photo',
                remove: () => new Promise(() => {}),
                enqueue,
            }),
        );
        expect(queued).toHaveLength(3);
        expect(['p1', 'p2', 'p3'].every(isFileRemoved)).toBe(true);
    });

    it('does not queue a second removal of the same file', () => {
        const { queued, enqueue } = toasts();
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'p1',
            type: 'photo',
            remove: () => Promise.resolve(),
            enqueue,
        });
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'p1',
            type: 'photo',
            remove: () => Promise.resolve(),
            enqueue,
        });
        expect(queued).toHaveLength(1);
    });

    it('brings back only the file whose removal is undone', () => {
        const { queued, enqueue } = toasts();
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'p1',
            type: 'photo',
            remove: () => Promise.resolve(),
            enqueue,
        });
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'p2',
            type: 'photo',
            remove: () => Promise.resolve(),
            enqueue,
        });
        queued[0]!.onUndo!();
        expect(isFileRemoved('p1')).toBe(false);
        expect(isFileRemoved('p2')).toBe(true);
    });

    it('keeps a file hidden after the server removes it', async () => {
        const { queued, enqueue } = toasts();
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'p1',
            type: 'photo',
            remove: () => Promise.resolve(),
            enqueue,
        });
        await queued[0]!.onCommit!();
        expect(isFileRemoved('p1')).toBe(true);
        expect(queued).toHaveLength(1);
    });

    it('brings back only the file whose removal failed and says why', async () => {
        const { queued, enqueue } = toasts();
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'd1',
            type: 'document',
            remove: () => Promise.reject(new Error('Offline.')),
            enqueue,
        });
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'd2',
            type: 'document',
            remove: () => Promise.resolve(),
            enqueue,
        });
        await queued[0]!.onCommit!();
        await flush();
        expect(isFileRemoved('d1')).toBe(false);
        expect(isFileRemoved('d2')).toBe(true);
        expect(queued[2]).toMatchObject({ message: 'Offline.', immediate: true });
    });

    it('tells listeners about every change', () => {
        let calls = 0;
        const stop = subscribeRemovedFiles(() => (calls += 1));
        const { enqueue } = toasts();
        queueFileRemoval({
            ownerId: null,
            targetId: 'task',
            url: 'p9',
            type: 'photo',
            remove: () => Promise.resolve(),
            enqueue,
        });
        restoreRemovedFile('p9');
        stop();
        expect(calls).toBe(2);
    });
});
