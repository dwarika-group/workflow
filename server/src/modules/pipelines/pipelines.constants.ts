import { encodeSearchCacheTerm } from 'util/search.util';

export type PipelineTimeOrder = 'NEW' | 'OLD';
export type PipelineNameOrder = 'ASC' | 'DSC';
export type PipelineOrder = PipelineTimeOrder | PipelineNameOrder;
export type PipelineSubmodule = 'blueprints' | 'projects' | 'repeating';

const accessScope = (isWrite: boolean, employeeId: string | null) => (isWrite ? 'write' : `read:${employeeId}`);

export const PIPELINE_ITEM_KEY = (submodule: PipelineSubmodule, id: string): string =>
    `v1:pipelines:${submodule}:item:${id}`;

export const PIPELINE_LIST_KEY = (
    submodule: PipelineSubmodule,
    isWrite: boolean,
    employeeId: string | null,
    order: PipelineOrder,
): string => `v1:pipelines:${submodule}:list:${accessScope(isWrite, employeeId)}:${order}`;

export const PIPELINE_OPTIONS_KEY = (submodule: PipelineSubmodule, isWrite: boolean, employeeId: string | null) =>
    `v1:pipelines:${submodule}:options:${accessScope(isWrite, employeeId)}`;

export const PIPELINE_SEARCH_KEY = (
    submodule: PipelineSubmodule,
    isWrite: boolean,
    employeeId: string | null,
    order: PipelineOrder,
    terms: readonly string[],
): string =>
    `v1:pipelines:${submodule}:search:${accessScope(isWrite, employeeId)}:${order}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;

export const PIPELINE_SUBMODULE_PATTERN = (submodule: PipelineSubmodule, kind: 'list' | 'options' | 'search') =>
    `v1:pipelines:${submodule}:${kind}:*`;
export const PIPELINE_ITEMS_PATTERN = (submodule: PipelineSubmodule): string => `v1:pipelines:${submodule}:item:*`;
export const PIPELINE_SEARCHES_PATTERN = (submodule: PipelineSubmodule): string => `v1:pipelines:${submodule}:search:*`;
export const PIPELINES_SEARCH_PATTERN = 'v1:pipelines:*:search:*';
