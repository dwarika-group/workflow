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
import { blueprintFileUrl, stepFileUrl, type ChainlistFile } from 'utils/attachmentUrl';

afterEach(() => [...getRemovedFiles()].forEach(restoreRemovedFile));

const photo1 = { type: 'photo' as const, name: `${'1'.repeat(26)}.webp` };
const document1 = { type: 'document' as const, name: `${'2'.repeat(26)}.pdf` };
const form1 = { type: 'photo' as const, name: `${'3'.repeat(26)}.webp` };
const form2 = { type: 'photo' as const, name: `${'4'.repeat(26)}.webp` };
const attachments: TaskAttachment[] = [{ type: 'location', lat: 1, lng: 2 }, photo1, document1];
const formData: RowFormField[] = [
    { type: 'text', label: 'Name', data: 'Asha' },
    { type: 'photos', label: 'Photos', data: [form1, form2] },
];
const step = { projectId: 'project', blueprintId: 'blueprint', stepId: 'step' };
const form = { projectId: 'project', blueprintId: 'blueprint' };
const stepUrl = (file: ChainlistFile) => stepFileUrl('project', 'blueprint', 'step', file);
const formUrl = (file: ChainlistFile) => blueprintFileUrl('project', 'blueprint', file);

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const toasts = () => {
    const queued: EnqueueOptions[] = [];
    return { queued, enqueue: (options: EnqueueOptions) => (queued.push(options), () => {}) };
};

describe('hiding removed files', () => {
    it('keeps the same lists when nothing is removed', () => {
        const removed = new Set(['elsewhere']);
        expect(withoutRemovedAttachments(attachments, removed, step)).toBe(attachments);
        expect(withoutRemovedFormFiles(formData, removed, form)).toBe(formData);
    });

    it('hides removed step files but keeps the location', () => {
        expect(withoutRemovedAttachments(attachments, new Set([stepUrl(photo1)]), step)).toEqual([
            attachments[0],
            attachments[2],
        ]);
    });

    it('hides removed entry photos and keeps other fields', () => {
        expect(withoutRemovedFormFiles(formData, new Set([formUrl(form1)]), form)).toEqual([
            formData[0],
            { type: 'photos', label: 'Photos', data: [form2] },
        ]);
    });

    it('keeps a file of the same name stored in another folder', () => {
        const otherStep = stepFileUrl('project', 'blueprint', 'other-step', photo1);
        expect(withoutRemovedAttachments(attachments, new Set([otherStep]), step)).toBe(attachments);
        const otherBlueprint = blueprintFileUrl('project', 'other-blueprint', form1);
        expect(withoutRemovedFormFiles(formData, new Set([otherBlueprint]), form)).toBe(formData);
    });

    it('passes staged blob strings through untouched', () => {
        const staged: RowFormField[] = [{ type: 'photos', label: 'Photos', data: ['blob:staged', form1] }];
        expect(withoutRemovedFormFiles(staged, new Set([formUrl(form1)]), form)).toEqual([
            { type: 'photos', label: 'Photos', data: ['blob:staged'] },
        ]);
    });

    it('rebuilds only the timeline rows that lost a file', () => {
        const point = { id: 't1', blueprint_id: 'blueprint', step_id: 'step', attachments } as TaskPoint;
        const untouched = { id: 'r2', form_data: [], points: [{ id: 't2', attachments: [] }] } as unknown as TaskRow;
        const touched = { id: 'r1', form_data: formData, points: [point] } as unknown as TaskRow;
        const [next, same] = withoutRemovedRowFiles(
            [touched, untouched],
            new Set([stepUrl(photo1), formUrl(form2)]),
            'project',
            'blueprint',
        );
        expect(same).toBe(untouched);
        expect(next!.points[0]!.attachments).toEqual([attachments[0], attachments[2]]);
        expect(next!.form_data[1]!.data).toEqual([form1]);
    });

    it('rebuilds only the workspace tasks that lost a file', () => {
        const task = {
            id: 't1',
            project_id: 'project',
            blueprint_id: 'blueprint',
            step_id: 'step',
            attachments,
            form_data: formData,
        } as WorkspaceTask;
        const other = { id: 't2', attachments: [], form_data: [] } as unknown as WorkspaceTask;
        const [next, same] = withoutRemovedTaskFiles([task, other], new Set([stepUrl(document1)]));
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
        await expect(queued[0]!.onCommit!()).rejects.toThrow();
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
