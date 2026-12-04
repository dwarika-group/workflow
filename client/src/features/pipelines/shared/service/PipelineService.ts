import type { StepFormLink } from 'features/chainlists/shared/utility/formTarget';
import { api, apiCall, endpointPath, ApiEndpoint, throwOnFailure } from 'services/apiClient';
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

interface ListResponse {
    blueprints: PipelineBlueprintData[];
}

interface BlueprintSearchResponse {
    blueprints: PipelineBlueprintData[];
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
    setting_form_submit: StepFormLink[] | null;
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
    formula_data: FormulaField[] | null;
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

interface ProjectUpdatePayload {
    name: string;
    doer_mode: 'EVERYONE' | 'WHITELIST' | 'BLACKLIST';
    doer_ids: string[];
}

const searchQuery = (q: string, page: number, order: 'NEWEST' | 'OLDEST', year: number | null) => {
    const params = new URLSearchParams({ q, page: String(page), order });
    if (year) params.set('year', String(year));
    return params.toString();
};

const blueprintSearchQuery = (q: string, order: 'NEWEST' | 'OLDEST', year: number | null) => {
    const params = new URLSearchParams({ q, order });
    if (year) params.set('year', String(year));
    return params.toString();
};

export const PipelineService = {
    async getList(): Promise<PipelineBlueprintData[]> {
        const res = await apiCall<ListResponse>(ApiEndpoint.pipeline.listBlueprints);
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load blueprints');
        return res.data.blueprints;
    },

    async search(
        q: string,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<BlueprintSearchResponse> {
        const res = await api.get<BlueprintSearchResponse>(
            `${endpointPath(ApiEndpoint.pipeline.searchBlueprints)}?${blueprintSearchQuery(q, order, year)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to search blueprints');
        return res.data;
    },

    async create(payload: BlueprintCreatePayload): Promise<PipelineBlueprintData> {
        const res = await apiCall<PipelineBlueprintData>(ApiEndpoint.pipeline.createBlueprint, {
            body: payload,
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create blueprint');
        return res.data;
    },

    async importFamily(payload: BlueprintExportItem[]): Promise<PipelineBlueprintData[]> {
        const res = await apiCall<{ blueprints: PipelineBlueprintData[] }>(ApiEndpoint.pipeline.importBlueprints, {
            body: payload,
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to import blueprints');
        return res.data.blueprints;
    },

    async update(id: string, payload: BlueprintPayload): Promise<PipelineBlueprintData> {
        const res = await apiCall<{
            blueprint: PipelineBlueprintData;
            affectedProjects: PipelineProjectData[];
            affectedRepeating?: PipelineRepeatingData[];
        }>(ApiEndpoint.pipeline.updateBlueprint, {
            body: payload,
            params: { blueprintId: id },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update blueprint');
        res.data.affectedProjects.forEach((project) => socket.emitLocal('pipelines:project:modify', { project }));
        res.data.affectedRepeating?.forEach((repeating) =>
            socket.emitLocal('pipelines:repeating:modify', { repeating }),
        );
        return res.data.blueprint;
    },

    async remove(id: string): Promise<void> {
        const res = await apiCall<{ affectedBlueprints: PipelineBlueprintData[] }>(
            ApiEndpoint.pipeline.removeBlueprint,
            {
                params: { blueprintId: id },
                queueOnOffline: true,
            },
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to remove blueprint');
        res.data.affectedBlueprints.forEach((blueprint) =>
            socket.emitLocal('pipelines:blueprint:modify', { blueprint }),
        );
    },

    async updateForm(id: string, form: FormFieldConfig[]): Promise<PipelineBlueprintData> {
        const res = await apiCall<PipelineBlueprintData>(ApiEndpoint.pipeline.updateBlueprintForm, {
            body: { form },
            params: { blueprintId: id },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update form');
        return res.data;
    },

    async addStep(blueprintId: string, payload: StepPayload, replacesId?: string): Promise<PipelineStep> {
        const res = await apiCall<{
            step: PipelineStep;
            tasks: SocketChainlistBackfillTask[];
            affectedBlueprints: PipelineBlueprintData[];
            affectedProjects: PipelineProjectData[];
        }>(ApiEndpoint.pipeline.createStep, {
            body: payload,
            params: { blueprintId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to add step');
        socket.emitLocal('pipelines:step:create', {
            blueprint_id: blueprintId,
            step: res.data.step,
            tasks: res.data.tasks,
            replacesId,
        });
        res.data.affectedBlueprints.forEach((blueprint) =>
            socket.emitLocal('pipelines:blueprint:modify', { blueprint }),
        );
        res.data.affectedProjects.forEach((project) => socket.emitLocal('pipelines:project:modify', { project }));
        return res.data.step;
    },

    async modifyStep(blueprintId: string, stepId: string, payload: StepPayload): Promise<PipelineStep> {
        const res = await apiCall<{
            step: PipelineStep;
            affectedBlueprints: PipelineBlueprintData[];
            affectedProjects: PipelineProjectData[];
        }>(ApiEndpoint.pipeline.updateStep, {
            body: payload,
            params: { blueprintId, stepId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update step');
        res.data.affectedBlueprints.forEach((blueprint) =>
            socket.emitLocal('pipelines:blueprint:modify', { blueprint }),
        );
        res.data.affectedProjects.forEach((project) => socket.emitLocal('pipelines:project:modify', { project }));
        return res.data.step;
    },

    async removeStep(blueprintId: string, stepId: string): Promise<void> {
        const res = await apiCall<{
            affectedBlueprints: PipelineBlueprintData[];
            affectedProjects: PipelineProjectData[];
            removedRows?: { id: string; project_id: string; blueprint_id: string }[];
        }>(ApiEndpoint.pipeline.removeStep, { params: { blueprintId, stepId }, queueOnOffline: true });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to remove step');
        res.data.affectedBlueprints.forEach((blueprint) =>
            socket.emitLocal('pipelines:blueprint:modify', { blueprint }),
        );
        res.data.affectedProjects.forEach((project) => socket.emitLocal('pipelines:project:modify', { project }));
        res.data.removedRows?.forEach((row) => socket.emitLocal('chainlists:timeline:row:remove', row));
    },

    async swapSteps(blueprintId: string, stepAId: string, stepBId: string): Promise<PipelineStep[]> {
        const res = await apiCall<{ steps: PipelineStep[] }>(ApiEndpoint.pipeline.swapSteps, {
            body: { step_a_id: stepAId, step_b_id: stepBId },
            params: { blueprintId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to swap steps');
        return res.data.steps;
    },

    async moveStep(blueprintId: string, draggedStepId: string, targetStepId: string): Promise<PipelineStep[]> {
        const res = await apiCall<{ steps: PipelineStep[] }>(ApiEndpoint.pipeline.moveSteps, {
            body: { step_a_id: draggedStepId, step_b_id: targetStepId },
            params: { blueprintId },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to move step');
        return res.data.steps;
    },

    async getProjects(page = 1): Promise<ProjectListResponse> {
        const res = await api.get<ProjectListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.listProjects)}?page=${page}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to load projects');
        return res.data;
    },

    async searchProjects(
        q: string,
        page = 1,
        order: 'NEWEST' | 'OLDEST' = 'NEWEST',
        year: number | null = null,
    ): Promise<ProjectListResponse> {
        const res = await api.get<ProjectListResponse>(
            `${endpointPath(ApiEndpoint.pipeline.searchProjects)}?${searchQuery(q, page, order, year)}`,
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to search projects');
        return res.data;
    },

    async createProjects(payloads: ProjectCreatePayload[]): Promise<PipelineProjectData[]> {
        const res = await apiCall<{ projects: PipelineProjectData[] }>(ApiEndpoint.pipeline.createProjects, {
            body: payloads,
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to create project');
        return res.data.projects;
    },

    async updateProject(id: string, payload: ProjectUpdatePayload): Promise<PipelineProjectData> {
        const res = await apiCall<{ project: PipelineProjectData; affectedRepeating: PipelineRepeatingData[] }>(
            ApiEndpoint.pipeline.updateProject,
            {
                body: payload,
                params: { id },
                queueOnOffline: true,
            },
        );
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to update project');
        res.data.affectedRepeating.forEach((repeating) =>
            socket.emitLocal('pipelines:repeating:modify', { repeating }),
        );
        return res.data.project;
    },

    async removeProject(id: string): Promise<void> {
        const res = await apiCall<{ blueprint_id: string; has_projects: boolean }>(ApiEndpoint.pipeline.removeProject, {
            params: { id },
            queueOnOffline: true,
        });
        if (!res.success || !res.data) throwOnFailure(res, 'Failed to remove project');
        const { blueprint_id, has_projects } = res.data;
        socket.emitLocal('pipelines:project:remove', { id, blueprint_id, has_projects });
    },
};
