import type { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { err } from 'util/errors.util';
import { toZonedDateKey } from 'util/timezone.util';
import {
    PROJECT_SETTING_ROWS_SELECT,
    PROJECT_SETTING_TYPE,
    projectSettingRows,
    readProjectFormSettings,
} from 'util/settings.util';
import type { ProjectFormSettings } from 'util/settings.util';

export type ProjectFormSettingInput = Omit<ProjectFormSettings, 'setting_password_protect_form'> & {
    setting_password_protect_form?: string | null;
};

export const lockFormTarget = (tx: Prisma.TransactionClient, projectId: string, blueprintId: string) =>
    tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${projectId + ':' + blueprintId}, 0))`;

export const findProjectFormSetting = (
    projectId: string,
    blueprintId: string,
    client: Prisma.TransactionClient = prisma,
): Promise<ProjectFormSettings | null> =>
    client.pipelineProjectSetting
        .findMany({
            where: { project_id: projectId, blueprint_id: blueprintId },
            select: PROJECT_SETTING_ROWS_SELECT.select,
        })
        .then((rows) => (rows.length === 0 ? null : readProjectFormSettings(rows)));

export const upsertProjectFormSetting = async (
    projectId: string,
    blueprintId: string,
    settings: ProjectFormSettingInput,
): Promise<ProjectFormSettings> =>
    prisma.$transaction(async (tx) => {
        await lockFormTarget(tx, projectId, blueprintId);
        const password = settings.setting_password_protect_form;
        const key = { project_id: projectId, blueprint_id: blueprintId };
        const passwordKey = { ...key, name: PROJECT_SETTING_TYPE.PASSWORD_PROTECT_FORM };
        const dateLimit = settings.date_limit;
        if (dateLimit && dateLimit <= toZonedDateKey(new Date())) {
            const current = await findProjectFormSetting(projectId, blueprintId, tx);
            if (current?.date_limit !== dateLimit) throw err('Choose a future date limit.', 422);
        }
        const limits = {
            serial_number_limit: settings.serial_number_limit,
            date_limit: dateLimit ? new Date(dateLimit + 'T00:00:00Z') : dateLimit,
        };
        for (const { name, status } of projectSettingRows(settings)) {
            const data = name === PROJECT_SETTING_TYPE.INTERNAL_FORM_ENABLED ? { status, ...limits } : { status };
            await tx.pipelineProjectSetting.upsert({
                where: { project_id_blueprint_id_name: { ...key, name } },
                create: { ...key, name, ...data },
                update: data,
            });
        }
        if (password === null) await tx.pipelineProjectSetting.deleteMany({ where: passwordKey });
        if (typeof password === 'string') {
            await tx.pipelineProjectSetting.upsert({
                where: { project_id_blueprint_id_name: passwordKey },
                create: { ...passwordKey, password },
                update: { password },
            });
        }
        return (await findProjectFormSetting(projectId, blueprintId, tx))!;
    });
