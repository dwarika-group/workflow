import { describe, it, expect, vi, beforeEach } from 'vitest';

interface Emission {
    event: string;
    data: unknown;
}

const emissions = vi.hoisted(() => [] as Emission[]);
const reads = vi.hoisted(() => ({ tasks: [] as unknown[], fail: false }));

vi.mock('modules/chainlists/chainlists.socket', () => ({
    emitWorkspaceTaskEvent: async (_projectId: string, _candidates: string[], event: string, data: unknown) =>
        emissions.push({ event, data }),
}));

vi.mock('modules/chainlists/workspace/workspace.model', async (importOriginal) => ({
    ...(await importOriginal<typeof import('modules/chainlists/workspace/workspace.model')>()),
    findWorkspaceTasksByIds: async () => {
        if (reads.fail) throw new Error('database unavailable');
        return reads.tasks;
    },
}));

import { broadcastNewWorkspaceTasks } from 'modules/chainlists/workspace/workspace.service';

const task = (id: string, row: unknown) => ({
    id,
    step_id: 'step-1',
    planned_at: new Date('2026-11-04T09:00:00Z'),
    attachments: [],
    remarks: null,
    row_id: `row-${id}`,
    project_id: 'project-1',
    blueprint_id: 'blueprint-1',
    step: { name: 'Step one', duration: 60, settings: [], doers: [{ doer_id: 'doer-1' }] },
    row,
    project: { name: 'Project one' },
    blueprint: { name: 'Blueprint one' },
});

const sentTaskIds = () =>
    emissions
        .filter((e) => e.event === 'chainlists:workspace:task:create')
        .map((e) => (e.data as { task: { id: string } }).task.id);

beforeEach(() => {
    emissions.length = 0;
    reads.tasks = [];
    reads.fail = false;
});

describe('announcing new Workspace tasks', () => {
    it('skips a task whose row was removed while it was being read, and still announces the rest', async () => {
        reads.tasks = [
            task('removed', null),
            task('kept', { serial_number: 7, form_data: [], created_at: new Date('2026-11-04T08:00:00Z') }),
        ];

        await expect(broadcastNewWorkspaceTasks(['removed', 'kept'])).resolves.toBeUndefined();

        expect(sentTaskIds()).toEqual(['kept']);
    });

    it('never throws, even when the tasks cannot be read', async () => {
        reads.fail = true;

        await expect(broadcastNewWorkspaceTasks(['any'])).resolves.toBeUndefined();

        expect(sentTaskIds()).toEqual([]);
    });
});
