import type { ModuleId } from 'routes/NavigationContext';
import type { SearchFilters } from 'providers/LayoutProvider/LayoutProvider.types';
import { getRecord, getAllRecords, putRecord, deleteRecords } from 'services/indexedDb';
import { newCuid } from 'utils/cuid';

export type SearchHistoryModule =
    | ModuleId
    | 'BLUEPRINTS'
    | 'PROJECTS'
    | 'REPEATING'
    | 'DISCREDITS'
    | 'LEADERBOARD'
    | 'LEAVES'
    | 'DEVICES'
    | 'CLOSURES'
    | 'HOLIDAYS'
    | 'WEEKS';

export const SEARCH_HISTORY_MAX = 7;

export interface SearchHistoryEntry {
    id: string;
    query: string;
    hits: number;
}

interface SearchHistoryRecord extends SearchHistoryEntry {
    module: SearchHistoryModule;
    created_at: number;
    updated_at: number;
}

interface SearchFiltersRecord {
    id: SearchHistoryModule;
    order: SearchFilters['order'];
    year: SearchFilters['year'];
    created_at: number;
    updated_at: number;
}

export const newSearchHistoryId = (): string => newCuid();

const sortByUsage = <T extends SearchHistoryEntry>(entries: T[]): T[] =>
    [...entries].sort((a, b) => b.hits - a.hits || (a.id < b.id ? 1 : -1));

export function mergeSearchHistoryEntry(
    entries: SearchHistoryEntry[],
    id: string,
    query: string,
): SearchHistoryEntry[] {
    const existing = entries.find((e) => e.query === query);
    const record: SearchHistoryEntry = existing ? { ...existing, hits: existing.hits + 1 } : { id, query, hits: 1 };
    const others = entries.filter((e) => e.query !== query);
    return sortByUsage([record, ...others]).slice(0, SEARCH_HISTORY_MAX);
}

export async function getSearchHistory(employeeId: string, module: SearchHistoryModule): Promise<SearchHistoryEntry[]> {
    const all = await getAllRecords<SearchHistoryRecord>(employeeId, 'SystemSearchHistory');
    return sortByUsage(all.filter((r) => r.module === module)).map(({ id, query, hits }) => ({ id, query, hits }));
}

export async function pushSearchHistory(
    employeeId: string,
    module: SearchHistoryModule,
    id: string,
    query: string,
): Promise<void> {
    const all = await getAllRecords<SearchHistoryRecord>(employeeId, 'SystemSearchHistory');
    const forModule = all.filter((r) => r.module === module);
    const merged = mergeSearchHistoryEntry(forModule, id, query);
    const keptIds = new Set(merged.map((e) => e.id));
    const staleIds = forModule.filter((r) => !keptIds.has(r.id)).map((r) => r.id);
    if (staleIds.length > 0) await deleteRecords(employeeId, 'SystemSearchHistory', staleIds);
    const updated = merged.find((e) => e.query === query);
    if (updated) await putRecord<SearchHistoryRecord>(employeeId, 'SystemSearchHistory', { ...updated, module });
}

export async function removeSearchHistoryEntry(employeeId: string, id: string): Promise<void> {
    await deleteRecords(employeeId, 'SystemSearchHistory', [id]);
}

export async function clearSearchHistory(employeeId: string, module: SearchHistoryModule): Promise<void> {
    const all = await getAllRecords<SearchHistoryRecord>(employeeId, 'SystemSearchHistory');
    await deleteRecords(
        employeeId,
        'SystemSearchHistory',
        all.filter((r) => r.module === module).map((r) => r.id),
    );
}

export async function getSearchFilters(employeeId: string, module: SearchHistoryModule): Promise<SearchFilters | null> {
    const record = await getRecord<SearchFiltersRecord>(employeeId, 'SystemSearchFilter', module);
    return record ? { order: record.order, year: record.year } : null;
}

export async function setSearchFilters(
    employeeId: string,
    module: SearchHistoryModule,
    filters: SearchFilters,
): Promise<void> {
    await putRecord<SearchFiltersRecord>(employeeId, 'SystemSearchFilter', {
        id: module,
        order: filters.order,
        year: filters.year,
    });
}
