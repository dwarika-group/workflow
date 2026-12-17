import { prisma } from 'config/database.config';
import { stepSettingCreates } from 'util/settings.util';
import { FORM_RECORD_SELECT, formRecordCreates, toFormData } from 'util/formRecord.util';
import { toAttachmentRecord, toTaskAttachments, type TaskAttachment } from 'util/storage.util';

const rnd = () => Math.random().toString(36).slice(2, 10);

export interface StepSpec {
    type?: 'STEP' | 'LINK';
    async?: boolean;
    yes?: string;
    no?: string;
    skip?: string;
    linkBlueprintId?: string;
    utility?: boolean;
    inheritTime?: boolean;
    chooseDoer?: boolean;
    notifyDoers?: boolean;
    doerId?: string;
    doerIds?: string[];
}

export interface Scope {
    blueprintIds: string[];
    projectIds: string[];
    employeeIds: string[];
    track: (s: { blueprintId?: string; projectId?: string; employeeId?: string }) => void;
    cleanup: () => Promise<void>;
}

export const createScope = (): Scope => {
    const blueprintIds: string[] = [];
    const projectIds: string[] = [];
    const employeeIds: string[] = [];
    return {
        blueprintIds,
        projectIds,
        employeeIds,
        track: ({ blueprintId, projectId, employeeId }) => {
            if (blueprintId) blueprintIds.push(blueprintId);
            if (projectId) projectIds.push(projectId);
            if (employeeId) employeeIds.push(employeeId);
        },
        cleanup: async () => {
            for (const id of projectIds) {
                await prisma.chainlistRow.deleteMany({ where: { project_id: id } });
                await prisma.pipelineProject.deleteMany({ where: { id } });
            }
            for (const id of blueprintIds) {
                await prisma.chainlistRow.deleteMany({ where: { blueprint_id: id } });
                await prisma.pipelineBlueprintStep.deleteMany({ where: { blueprint_id: id } });
                await prisma.pipelineBlueprint.deleteMany({ where: { id } });
            }
            if (employeeIds.length > 0) await prisma.employee.deleteMany({ where: { id: { in: employeeIds } } });
        },
    };
};

export const createEmployee = async (scope: Scope, label: string) => {
    const tag = rnd();
    const employee = await prisma.employee.create({
        data: {
            name: `Test ${label} ${tag}`,
            phone_code: '+1',
            phone: tag,
            designation: 'Tester',
            email: `test-${tag}@example.com`,
            start_time: '09:00',
            working_hours: 8,
            break_duration: 30,
            gender: 'OTHER',
            qualification: 'BACHELORS',
            department: 'Engineering',
            blood_group: 'A_POS',
        },
        select: { id: true, name: true },
    });
    scope.track({ employeeId: employee.id });
    return employee;
};

export const pickEmployees = async (count: number) => {
    const rows = await prisma.employee.findMany({
        where: { deleted_at: null },
        select: { id: true, name: true },
        take: count,
        orderBy: { created_at: 'asc' },
    });
    if (rows.length < count) throw new Error(`test requires ${count} employees in the database`);
    return rows;
};

export const createBlueprint = async (scope: Scope, label: string, steps: StepSpec[], doerId: string) => {
    const blueprint = await prisma.pipelineBlueprint.create({
        data: {
            name: `Test ${label} ${rnd()}`,
            description: `integration test blueprint for ${label}`,
            form: [],
        },
        select: { id: true },
    });
    scope.track({ blueprintId: blueprint.id });

    const created = [];
    for (const [i, spec] of steps.entries()) {
        const isLink = spec.type === 'LINK';
        created.push(
            await prisma.pipelineBlueprintStep.create({
                data: {
                    blueprint_id: blueprint.id,
                    position: i,
                    name: `Test ${label} step number ${i + 1}`,
                    type: isLink ? 'LINK' : 'STEP',
                    duration: isLink || spec.utility ? 0 : 60,
                    settings: {
                        create: stepSettingCreates({
                            setting_async_mode: spec.async ?? spec.utility ?? false,
                            ...(isLink
                                ? {}
                                : {
                                      setting_utility_mode: spec.utility ?? false,
                                      setting_remarks: spec.utility ?? false,
                                      setting_inherit_time: spec.inheritTime ?? false,
                                      setting_choose_doer: spec.chooseDoer ?? false,
                                      ...(spec.notifyDoers ? { setting_notify_doers: true } : {}),
                                      setting_file_upload: spec.utility ? 'OPTIONAL' : 'DISABLED',
                                      setting_yes_action: (spec.yes ?? 'CONTINUE_NEXT') as never,
                                      setting_no_action: (spec.no ?? 'STOP') as never,
                                      setting_skip_action: (spec.skip ?? 'CONTINUE_NEXT') as never,
                                  }),
                        }),
                    },
                    ...(isLink
                        ? { link_blueprint_id: spec.linkBlueprintId! }
                        : {
                              doers: {
                                  create: (spec.doerIds ?? [spec.doerId ?? doerId]).map((doer_id) => ({ doer_id })),
                              },
                          }),
                },
                select: { id: true, position: true },
            }),
        );
    }
    return { id: blueprint.id, steps: created };
};

export const createProject = async (scope: Scope, blueprintId: string, label: string) => {
    const project = await prisma.pipelineProject.create({
        data: { blueprint_id: blueprintId, name: `Test ${label} project ${rnd()}` },
        select: { id: true },
    });
    scope.track({ projectId: project.id });
    return project;
};

export const createRow = async (
    projectId: string,
    blueprintId: string,
    stepIds: string[],
    state: (index: number) => { planned?: Date | null; completed?: Date | null },
) => {
    return prisma.chainlistRow.create({
        data: {
            project_id: projectId,
            blueprint_id: blueprintId,
            serial_number: 1,
            tasks: {
                create: stepIds.map((step_id, i) => {
                    const s = state(i);
                    return {
                        project_id: projectId,
                        blueprint_id: blueprintId,
                        step_id,
                        planned_at: s.planned ?? null,
                        completed_at: s.completed ?? null,
                    };
                }),
            },
        },
        select: {
            id: true,
            tasks: { select: { id: true, step_id: true }, orderBy: { step: { position: 'asc' } } },
        },
    });
};

export const taskStates = (rowId: string) =>
    prisma.chainlistRowTask.findMany({
        where: { row_id: rowId },
        select: { id: true, planned_at: true, completed_at: true, cancelled_at: true },
        orderBy: { step: { position: 'asc' } },
    });

export const attachmentRows = (attachments: readonly TaskAttachment[]) => ({
    create: attachments.map(toAttachmentRecord),
});

export const replaceAttachments = (attachments: readonly TaskAttachment[]) => ({
    deleteMany: {},
    ...attachmentRows(attachments),
});

export const taskAttachmentsOf = async (taskId: string) =>
    toTaskAttachments(
        await prisma.chainlistRowTaskAttachment.findMany({
            where: { task_id: taskId },
            orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
            select: { data: true, type: true },
        }),
    );

export const formRecords = (formData: unknown) => formRecordCreates(formData);

export const replaceFormRecords = (formData: unknown) => ({ deleteMany: {}, ...formRecordCreates(formData) });

const formRecordsOf = (where: { row_id: string } | { link_id: string }) =>
    prisma.chainlistFormRecord.findMany({ where, ...FORM_RECORD_SELECT });

export const rowFormData = async (rowId: string) => toFormData(await formRecordsOf({ row_id: rowId }));

export const linkFormData = async (taskId: string) => {
    const link = await prisma.chainlistRowTaskLink.findUnique({ where: { row_task_id: taskId }, select: { id: true } });
    return link ? toFormData(await formRecordsOf({ link_id: link.id })) : null;
};
