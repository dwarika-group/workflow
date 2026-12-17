import { findProjectForms } from 'util/projectForms';
import { projectFormFields } from 'util/projectFormFields';
import { emitToUsers } from 'core/emitter';
import { broadcastPublicFormUpdate } from 'modules/chainlists/chainlists.service';
import { chainlistProjectRecipients } from 'modules/chainlists/chainlists.socket';
import { loadFormBlueprints } from 'modules/chainlists/forms/forms.model';
import { upsertProjectFormSetting, findProjectFormSetting, type ProjectFormSettingInput } from './formSettings.model';
import { publicFormSettings, shapeFormSettings } from 'util/settings.util';
import { err } from 'util/errors.util';
import { findProjectsByIds, type ProjectRow } from './projects.model';
import { shapeProject } from './projects.view';
import { invalidateProject } from './projects.service';

export const shapeProjectsWithForms = async (projects: ProjectRow[]) => {
    if (!projects.length) return [];
    const blueprints = await loadFormBlueprints();
    return projects.map((project) => {
        const { forms } = findProjectForms(project.blueprint_id, blueprints);
        const settings = shapeFormSettings(project.form_settings);
        return shapeProject(
            project,
            forms.map(({ id, name, form }) => ({
                blueprint_id: id,
                name,
                form: projectFormFields(form, id === project.blueprint_id),
                start_number: id === project.blueprint_id ? project.start_number : null,
                setting: settings[id] ?? null,
            })),
        );
    });
};

export const setProjectFormSetting = async (
    projectId: string,
    blueprintId: string,
    settings: ProjectFormSettingInput,
) => {
    const [[project], blueprints] = await Promise.all([findProjectsByIds([projectId]), loadFormBlueprints()]);
    if (!project) throw err('Project could not be found.', 404);
    const { forms } = findProjectForms(project.blueprint_id, blueprints);
    if (!forms.some(({ id }) => id === blueprintId)) throw err('Form could not be found.', 404);
    const updated = await upsertProjectFormSetting(projectId, blueprintId, settings);
    await invalidateProject([projectId]);
    await broadcastPublicFormUpdate(projectId, blueprintId);
    return publicFormSettings(updated);
};

export const emitFormSettingChange = async (projectId: string, blueprintId: string) => {
    const [settings, recipients] = await Promise.all([
        findProjectFormSetting(projectId, blueprintId),
        chainlistProjectRecipients(projectId),
    ]);
    if (settings) {
        emitToUsers(recipients, 'chainlists:project:form-setting:modify', {
            project_id: projectId,
            blueprint_id: blueprintId,
            ...publicFormSettings(settings),
        });
    }
};
