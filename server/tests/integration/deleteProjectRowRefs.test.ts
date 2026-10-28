import { describe, it, expect, afterEach } from 'vitest';
import { prisma } from 'config/database.config';
import { deleteProject } from 'modules/pipelines/projects/projects.service';
import { createScope } from '../fixtures';

let scope = createScope();
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
});

describe('deleting a project', () => {
    it('returns row refs for every deleted row so the controller can emit remove events', async () => {
        const bp = await prisma.pipelineBlueprint.create({
            data: { name: `Test del rows ${Date.now()}`, description: 'test', form_schema: [] },
            select: { id: true },
        });
        scope.track({ blueprintId: bp.id });
        const project = await prisma.pipelineProject.create({
            data: { blueprint_id: bp.id, name: `Test del rows project ${Date.now()}` },
            select: { id: true },
        });
        const row = await prisma.chainlistRow.create({
            data: { project_id: project.id, blueprint_id: bp.id, serial_number: 1, form_data: [] },
            select: { id: true },
        });

        const result = await deleteProject(project.id);

        expect(result.removed_rows).toEqual([{ id: row.id, project_id: project.id, blueprint_id: bp.id }]);
    });
});
