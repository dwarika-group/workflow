import type { StepFormLink } from 'features/chainlists/shared/utility/formTarget';
import {
    api,
    apiCall,
    endpointPath,
    ApiEndpoint,
    throwOnFailure,
    toQueryString,
    writeResult,
} from 'services/apiClient';
import socket from 'services/socketClient';
import type { SocketChainlistBackfillTask } from 'services/socketClient';
import type { PaginationMeta } from 'utils/pagination';
import type {
    PipelineBlueprintData,
    PipelineStep,
    PipelineStepAction,
    PipelineFileUpload,
    FormFieldConfig,
    FormulaField,
} from 'features/pipelines/blueprints/series/BlueprintItem.types';
import type { PipelineProjectData } from 'features/pipelines/projects/series/ProjectItem.types';
import type { PipelineRepeatingData } from 'features/pipelines/repeating/series/RepeatingItem.types';
import type { BlueprintExportItem } from 'features/pipelines/shared/utility/blueprintTransfer';
import type { FormSettingDraft } from 'features/pipelines/projects/dialog/FormSettings/FormSettingsDialog.types';
import type { NameOrder } from 'utils/sortOrder';

interface BlueprintOptionsResponse {
    blueprints: PipelineBlueprintData[];
}

interface BlueprintListResponse extends BlueprintOptionsResponse {
    pagination: PaginationMeta;
}

interface BlueprintPayload {
    name: string;
    description: string;
}

interface BlueprintCreatePayload extends BlueprintPayload {
    form: FormFieldConfig[];
}

interface NormalStepPayload {
    type: 'STEP';
    doer_ids: string[];
    name: string;
    color: string | null;
    duration: number;
    setting_async_mode: boolean;
    setting_inherit_time: boolean;
    setting_examine_timetable: boolean;
    setting_notify_doers: boolean;
    setting_choose_doer: boolean;
    setting_remarks: boolean;
    setting_form_submit: boolean;
    form_links: StepFormLink[];
    setting_file_upload: PipelineFileUpload;
    setting_additional_duration: boolean;
    setting_utility_mode: boolean;
    setting_yes_action: PipelineStepAction;
    setting_yes_jump_step_id: string | null;
    setting_no_action: PipelineStepAction;
    setting_no_jump_step_id: string | null;
    setting_skip_action: PipelineStepAction;
    setting_skip_jump_step_id: string | null;
}

interface LinkStepPayload {
    type: 'LINK';
    name: string;
    color: string | null;
    link_blueprint_id: string;
    setting_async_mode: boolean;
    setting_independent_form: boolean;
    setting_forward_uploads: boolean;
    setting_computed_columns: boolean;
    formula_data: FormulaField[];
}

type StepPayload = NormalStepPayload | LinkStepPayload;

interface ProjectListResponse {
    projects: PipelineProjectData[];
    pagination: PaginationMeta;
}

interface ProjectCreatePayload {
    blueprint_id: string;
    name: string;
    start_number: number;
}

type ProjectFormSettingPayload = Partial<FormSettingDraft>;

interface ProjectUpdatePayload {
    name: string;
    doer_mode: 'EVERYONE' | 'WHITELIST' | 'BLACKLIST';
    doer_ids: string[];
}

export const PipelineService = {
    async getBlueprintOptions(): Promise<PipelineBlueprintData[]> {
        const res = await apiCall<BlueprintOptionsResponse>(ApiEndpoint.pipeline.blueprintOptions);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load blueprints');
        return res.data.blueprints;
    },

    async getList(page: number, order: NameOrder): Promise<BlueprintListResponse> {
        const res = await api.get<BlueprintListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.listBlueprints)}?${toQueryString({ page, order })}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load blueprints');
        return res.data;
    },

    async search(q: string, page: number, order: NameOrder): Promise<BlueprintListResponse> {
        const params = toQueryString({ q, page, order });
        const res = await api.get<BlueprintListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.searchBlueprints)}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to search blueprints');
        return res.data;
    },

    async create(
        payload: BlueprintCreatePayload,
        optimisticIds: string[],
    ): Promise<PipelineBlueprintData | null | undefined> {
        const res = await apiCall<PipelineBlueprintData>(ApiEndpoint.pipeline.createBlueprint, {
            body: payload,
            queueOnOffline: true,
            optimisticIds,
        });
        return writeResult(res, 'Failed to create blueprint');
    },

    async importFamily(
        payload: BlueprintExportItem[],
        optimisticIds: string[],
    ): Promise<PipelineBlueprintData[] | null | undefined> {
        const res = await apiCall<{ blueprints: PipelineBlueprintData[] }>(ApiEndpoint.pipeline.importBlueprints, {
            body: payload,
            queueOnOffline: true,
            optimisticIds,
        });
        const result = writeResult(res, 'Failed to import blueprints');
        return result && result.blueprints;
    },

    async update(id: string, payload: BlueprintPayload): Promise<PipelineBlueprintData | null | undefined> {
        const res = await apiCall<{
            blueprint: PipelineBlueprintData;
            affectedProjects: PipelineProjectData[];
            affectedRepeating?: PipelineRepeatingData[];
        }>(ApiEndpoint.pipeline.updateBlueprint, {
            body: payload,
            params: { blueprintId: id },
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to update blueprint');
        if (!result) return result;
        result.affectedProjects.forEach((project) => socket.emitLocal('pipelines:project:modify', { project }));
        result.affectedRepeating?.forEach((repeating) => socket.emitLocal('pipelines:repeating:modify', { repeating }));
        return result.blueprint;
    },

    async remove(id: string): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.pipeline.removeBlueprint, {
            params: { blueprintId: id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to remove blueprint') === undefined ? undefined : null;
    },

    async updateForm(id: string, form: FormFieldConfig[]): Promise<PipelineBlueprintData | null | undefined> {
        const res = await apiCall<PipelineBlueprintData>(ApiEndpoint.pipeline.updateBlueprintForm, {
            body: { form },
            params: { blueprintId: id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to update form');
    },

    async addStep(blueprintId: string, payload: StepPayload, tempId: string): Promise<PipelineStep | null | undefined> {
        const res = await apiCall<{
            step: PipelineStep;
            tasks: SocketChainlistBackfillTask[];
            affectedBlueprints: PipelineBlueprintData[];
            affectedProjects: PipelineProjectData[];
        }>(ApiEndpoint.pipeline.createStep, {
            body: payload,
            params: { blueprintId },
            queueOnOffline: true,
            optimisticIds: [tempId],
        });
        const result = writeResult(res, 'Failed to create step');
        if (!result) return result;
        socket.emitLocal('pipelines:step:create', {
            blueprint_id: blueprintId,
            step: result.step,
            tasks: result.tasks,
            replacesId: tempId,
        });
        result.affectedBlueprints.forEach((blueprint) => socket.emitLocal('pipelines:blueprint:modify', { blueprint }));
        result.affectedProjects.forEach((project) => socket.emitLocal('pipelines:project:modify', { project }));
        return result.step;
    },

    async modifyStep(
        blueprintId: string,
        stepId: string,
        payload: StepPayload,
    ): Promise<PipelineStep | null | undefined> {
        const res = await apiCall<{
            step: PipelineStep;
            affectedBlueprints: PipelineBlueprintData[];
            affectedProjects: PipelineProjectData[];
        }>(ApiEndpoint.pipeline.updateStep, {
            body: payload,
            params: { blueprintId, stepId },
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to update step');
        if (!result) return result;
        result.affectedBlueprints.forEach((blueprint) => socket.emitLocal('pipelines:blueprint:modify', { blueprint }));
        result.affectedProjects.forEach((project) => socket.emitLocal('pipelines:project:modify', { project }));
        return result.step;
    },

    async removeStep(blueprintId: string, stepId: string): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.pipeline.removeStep, {
            params: { blueprintId, stepId },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to remove step') === undefined ? undefined : null;
    },

    async swapSteps(
        blueprintId: string,
        stepAId: string,
        stepBId: string,
        expectedStepIds: string[],
    ): Promise<PipelineStep[] | null | undefined> {
        const res = await apiCall<{ steps: PipelineStep[] }>(ApiEndpoint.pipeline.swapSteps, {
            body: { step_a_id: stepAId, step_b_id: stepBId, expected_step_ids: expectedStepIds },
            params: { blueprintId },
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to swap steps');
        return result && result.steps;
    },

    async moveStep(
        blueprintId: string,
        draggedStepId: string,
        targetStepId: string,
        expectedStepIds: string[],
    ): Promise<PipelineStep[] | null | undefined> {
        const res = await apiCall<{ steps: PipelineStep[] }>(ApiEndpoint.pipeline.moveSteps, {
            body: { step_a_id: draggedStepId, step_b_id: targetStepId, expected_step_ids: expectedStepIds },
            params: { blueprintId },
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to move step');
        return result && result.steps;
    },

    async getProjects(page: number, order: NameOrder): Promise<ProjectListResponse> {
        const res = await api.get<ProjectListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.listProjects)}?${toQueryString({ page, order })}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load projects');
        return res.data;
    },

    async searchProjects(q: string, page: number, order: NameOrder): Promise<ProjectListResponse> {
        const params = toQueryString({ q, page, order });
        const res = await api.get<ProjectListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.searchProjects)}?${params}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to search projects');
        return res.data;
    },

    async createProjects(
        payloads: ProjectCreatePayload[],
        optimisticIds: string[],
    ): Promise<PipelineProjectData[] | null | undefined> {
        const res = await apiCall<{ projects: PipelineProjectData[] }>(ApiEndpoint.pipeline.createProjects, {
            body: payloads,
            queueOnOffline: true,
            optimisticIds,
        });
        const result = writeResult(res, 'Failed to create project');
        return result && result.projects;
    },

    async updateProject(id: string, payload: ProjectUpdatePayload): Promise<PipelineProjectData | null | undefined> {
        const res = await apiCall<{
            project: PipelineProjectData;
            affectedRepeating: PipelineRepeatingData[];
        }>(ApiEndpoint.pipeline.updateProject, {
            body: payload,
            params: { id },
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to update project');
        if (!result) return result;
        result.affectedRepeating.forEach((repeating) => socket.emitLocal('pipelines:repeating:modify', { repeating }));
        return result.project;
    },

    async updateProjectFormSetting(
        projectId: string,
        blueprintId: string,
        body: ProjectFormSettingPayload,
    ): Promise<PipelineProjectData | null | undefined> {
        const res = await apiCall<{ project: PipelineProjectData }>(ApiEndpoint.pipeline.projectFormSetting, {
            params: { projectId, blueprintId },
            body,
            queueOnOffline: true,
        });
        const result = writeResult(res, 'Failed to update form settings');
        return result && result.project;
    },

    async removeProject(id: string): Promise<null | undefined> {
        const res = await apiCall(ApiEndpoint.pipeline.removeProject, {
            params: { id },
            queueOnOffline: true,
        });
        return writeResult(res, 'Failed to remove project') === undefined ? undefined : null;
    },
};
