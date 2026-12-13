import { prisma } from 'config/database.config';
import { emitToUsers } from 'core/emitter';
import { broadcastPublicFormUpdate } from 'modules/chainlists/chainlists.service';
import {
    computeEffectiveDoerIds,
    findBlueprintDoerIds,
    findChainlistsWriteEmployeeIds,
} from 'modules/chainlists/chainlists.model';
import { findProjectForms, loadFormBlueprints } from 'modules/chainlists/forms/forms.model';
import { upsertProjectFormSetting, findProjectFormSetting, type ProjectFormSettingInput } from './formSettings.model';
import { shapeFormSettings } from 'util/settings.util';
import { err } from 'util/errors.util';
import { findProjectsByIds } from './projects.model';
import { invalidateProject } from './projects.service';

export const listProjectFormSettings = async (projectId: string) => {
    const [[project], blueprints] = await Promise.all([findProjectsByIds([projectId]), loadFormBlueprints()]);
    if (!project) throw err('Project could not be found.', 404);
    const { forms } = findProjectForms(project.blueprint_id, blueprints);
    const settings = shapeFormSettings(project.form_settings);
    return forms.map(({ id, name, form }) => ({
        blueprint_id: id,
        name,
        form,
        start_number: id === project.blueprint_id ? project.start_number : null,
        setting: settings[id] ?? null,
    }));
};

export const setProjectFormSetting = async (
    projectId: string,
    blueprintId: string,
    settings: ProjectFormSettingInput,
) => {
    const forms = await listProjectFormSettings(projectId);
    if (!forms.some(({ blueprint_id }) => blueprint_id === blueprintId)) throw err('Form could not be found.', 404);
    const updated = await upsertProjectFormSetting(projectId, blueprintId, settings);
    await invalidateProject();
    await broadcastPublicFormUpdate(projectId, blueprintId);
    return updated;
};

export const emitFormSettingChange = async (projectId: string, blueprintId: string, actorId?: string) => {
    const [[project], settings, chainlistsWriters, pipelinesWriters] = await Promise.all([
        findProjectsByIds([projectId]),
        findProjectFormSetting(projectId, blueprintId),
        findChainlistsWriteEmployeeIds(),
        prisma.employeePermission.findMany({
            where: { name: 'PIPELINES', status: 'WRITE' },
            select: { employee_id: true },
        }),
    ]);
    if (!project || !settings) return;
    const doers = computeEffectiveDoerIds(
        project.doer_mode,
        project.doer_list.map(({ doer_id }) => doer_id),
        await findBlueprintDoerIds(project.blueprint.id),
    );
    emitToUsers(
        [
            ...chainlistsWriters,
            ...pipelinesWriters.map(({ employee_id }) => employee_id),
            ...doers,
            ...(actorId ? [actorId] : []),
        ],
        'chainlists:project:form-setting:modify',
        { project_id: projectId, blueprint_id: blueprintId, ...settings },
    );
};
