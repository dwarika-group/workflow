import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { prisma } from 'config/database.config';
import { resolveTaskSubmission } from 'modules/chainlists/chainlists.service';
import { removeRow } from 'modules/chainlists/timeline/timeline.service';
import { formAttachmentFiles } from 'util/storage.util';
import { drainFileDeletions } from '../drainFileDeletions';
import { createScope, pickEmployees, createBlueprint, createProject, formRecords, rowFormData } from '../fixtures';

const CHAINLISTS_DIR = path.join(__dirname, '../../uploads/chainlists');

let scope = createScope();
const createdFiles: string[] = [];
afterEach(async () => {
    await scope.cleanup();
    scope = createScope();
    for (const file of createdFiles.splice(0)) fs.rmSync(file, { force: true });
});

describe('RESTART_DUPLICATE', () => {
    it("gives the duplicated row its own copy of the original's photo/document files", async () => {
        const [emp] = await pickEmployees(1);
        const bp = await createBlueprint(scope, 'dup-files', [{ no: 'RESTART_DUPLICATE' }], emp!.id);
        const project = await createProject(scope, bp.id, 'dup-files');

        const filename = `${'0'.repeat(13)}${Date.now()}.webp`;
        const dir = path.join(CHAINLISTS_DIR, project.id, bp.id, 'photos');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, filename), 'fake image data');
        createdFiles.push(path.join(dir, filename));

        const row = await prisma.chainlistRow.create({
            data: {
                project_id: project.id,
                blueprint_id: bp.id,
                serial_number: 1,
                records: formRecords([{ type: 'photos', label: 'Photos', data: [{ type: 'photo', name: filename }] }]),
                tasks: {
                    create: [
                        {
                            project_id: project.id,
                            blueprint_id: bp.id,
                            step_id: bp.steps[0]!.id,
                            planned_at: new Date(),
                        },
                    ],
                },
            },
            select: { tasks: { select: { id: true } } },
        });

        await resolveTaskSubmission(row.tasks[0]!.id, 'CANCELLED', emp!.id);

        const rows = await prisma.chainlistRow.findMany({
            where: { project_id: project.id },
            select: { id: true },
        });
        expect(rows).toHaveLength(2);

        const filenames = await Promise.all(
            rows.map(async (r) => formAttachmentFiles(await rowFormData(r.id))[0]!.name),
        );
        expect(new Set(filenames).size).toBe(2);
        expect(filenames).toContain(filename);
        createdFiles.push(...filenames.map((f) => path.join(dir, f)));
        for (const f of filenames) {
            expect(f).toMatch(/^\d{26}\.webp$/);
            expect(fs.readFileSync(path.join(dir, f), 'utf8')).toBe('fake image data');
        }

        await removeRow(rows[0]!.id);
        await drainFileDeletions();
        expect(fs.existsSync(path.join(dir, filenames[0]!))).toBe(false);
        expect(fs.existsSync(path.join(dir, filenames[1]!))).toBe(true);
    });
});
