import { FORM_RECORD_SELECT } from 'util/formRecord.util';
import { drainFileDeletions } from '../drainFileDeletions';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomInt } from 'node:crypto';
import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { queueChainlistFileDeletions, resolveChainlistFile } from 'util/storage.util';
import type { ChainlistFolder } from 'util/storage.util';
import { propagateStartCardToParents } from 'modules/chainlists/timeline/timeline.propagate';
import type { SnapshotFileChanges } from 'modules/chainlists/timeline/timeline.propagate';
import { createScope, formRecords, linkFormData } from '../fixtures';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

let scope = createScope();
afterEach(async () => {
    await Promise.all(
        scope.projectIds.map((id) => fs.rm(path.join(CHAINLISTS_DIR, id), { recursive: true, force: true })),
    );
    await scope.cleanup();
    scope = createScope();
});

const store = async (folder: ChainlistFolder, contents: string) => {
    const name = `${randomInt(10 ** 13)
        .toString()
        .padStart(13, '0')}${Date.now()}.webp`;
    const { path: file } = resolveChainlistFile(folder, 'photo', name);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, contents);
    return { name, file };
};

const seed = async () => {
    const receiving = await prisma.pipelineBlueprint.create({
        data: { name: `Test snapshot child ${Date.now()}`, description: 'test', form: [] },
        select: { id: true },
    });
    scope.track({ blueprintId: receiving.id });
    const order = await prisma.pipelineBlueprint.create({
        data: { name: `Test snapshot parent ${Date.now()}`, description: 'test', form: [] },
        select: { id: true },
    });
    scope.track({ blueprintId: order.id });
    const linkStep = await prisma.pipelineBlueprintStep.create({
        data: {
            blueprint_id: order.id,
            position: 0,
            name: 'Snapshot link',
            type: 'LINK',
            duration: 0,
            link_blueprint_id: receiving.id,
            settings: { create: stepSettingCreates({ setting_independent_form: true }) },
        },
        select: { id: true },
    });
    const project = await prisma.pipelineProject.create({
        data: { blueprint_id: order.id, name: `Test snapshot project ${Date.now()}` },
        select: { id: true },
    });
    scope.track({ projectId: project.id });
    const orderRow = await prisma.chainlistRow.create({
        data: {
            project_id: project.id,
            blueprint_id: order.id,
            serial_number: 1,
            tasks: {
                create: [
                    { project_id: project.id, blueprint_id: order.id, step_id: linkStep.id, planned_at: new Date() },
                ],
            },
        },
        select: { tasks: { select: { id: true } } },
    });
    const childForm = { projectId: project.id, blueprintId: receiving.id };
    const parentStep = { projectId: project.id, blueprintId: order.id, stepId: linkStep.id };

    const receive = async (name: string | null) => {
        const changes: SnapshotFileChanges = { copiedFiles: [], purgedFiles: [] };
        const row = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: receiving.id,
                serial_number: 1,
                records: formRecords(
                    name ? [{ type: 'photos', label: 'Photos', data: [{ type: 'photo', name }] }] : [],
                ),
            },
            select: {
                id: true,
                project_id: true,
                blueprint_id: true,
                serial_number: true,
                records: FORM_RECORD_SELECT,
            },
        });
        await prisma.$transaction((tx) => propagateStartCardToParents(tx, row, changes));
        return changes;
    };
    const snapshot = async () => (await linkFormData(orderRow.tasks[0]!.id)) ?? undefined;

    return { linkStep, childForm, parentStep, receive, snapshot };
};

describe('link snapshot files', () => {
    it('copies snapshot files into the parent step folder and deletes them once dropped', async () => {
        const { linkStep, childForm, parentStep, receive, snapshot } = await seed();
        const photo = await store(childForm, 'child photo');

        const added = await receive(photo.name);
        const parentCopy = resolveChainlistFile(parentStep, 'photo', photo.name).path;
        expect(parentCopy).not.toBe(photo.file);
        expect(await fs.readFile(parentCopy, 'utf8')).toBe('child photo');
        expect(added.copiedFiles).toEqual([{ ...parentStep, type: 'photo', name: photo.name }]);
        expect(added.purgedFiles).toEqual([]);
        expect(await snapshot()).toEqual([
            { type: 'photos', label: 'Photos', data: [{ type: 'photo', name: photo.name }] },
        ]);

        await prisma.pipelineBlueprintStepSetting.update({
            where: { step_id_name: { step_id: linkStep.id, name: 'INDEPENDENT_FORM' } },
            data: { status_bool: false },
        });
        const dropped = await receive(null);
        expect(await snapshot()).toEqual([]);
        expect(dropped.purgedFiles).toEqual([{ ...parentStep, type: 'photo', name: photo.name }]);

        await queueChainlistFileDeletions(dropped.purgedFiles);
        await drainFileDeletions();
        await expect(fs.access(parentCopy)).rejects.toMatchObject({ code: 'ENOENT' });
        expect(await fs.readFile(photo.file, 'utf8')).toBe('child photo');
    });

    it('keeps a snapshot copy while the parent task still references it', async () => {
        const { childForm, parentStep, receive } = await seed();
        const photo = await store(childForm, 'kept photo');
        await receive(photo.name);
        const parentCopy = resolveChainlistFile(parentStep, 'photo', photo.name).path;

        await queueChainlistFileDeletions([{ ...parentStep, type: 'photo', name: photo.name }]);
        await drainFileDeletions();

        expect(await fs.readFile(parentCopy, 'utf8')).toBe('kept photo');
    });
});
