import { getCacheRevision, jitter, REDIS_TTL, singleFlight } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { redisRecord } from 'config/redisRecord.config';
import { CHECKLIST_PEOPLE_SEARCH_REVISION } from 'modules/checklists/checklists.constants';
import { searchKeywords } from 'util/searchMatch';
import { paginateRows } from 'util/list.util';
import { sortPipelineNames, type PipelineSearchPerson } from 'util/pipelineSearch';
import { searchProjectedRecords } from 'util/searchProjection';
import { encodeSearchCacheTerm, SEARCH_CACHE_VERSION } from 'util/search.util';

export type PipelineOrder = 'NEWEST' | 'OLDEST';

type Row = { id: string; name: string; created_at: string | Date };

export function sortPipelineRows<T extends Row>(rows: readonly T[], order: PipelineOrder): T[] {
    const direction = order === 'OLDEST' ? 1 : -1;
    return [...rows].sort(
        (a, b) =>
            direction *
            (new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id.localeCompare(b.id)),
    );
}

export const paginatePipelineRows = <T extends Row>(rows: T[], page: number, order: PipelineOrder, byName = false) =>
    paginateRows(byName ? sortPipelineNames(rows, order) : sortPipelineRows(rows, order), page, (row) => row);

export async function searchPipelineRows<T extends Row>({
    revisionKeys,
    isWrite,
    employeeId,
    q,
    order,
    page,
    load,
    ids,
    fields,
    cacheNamespace = 'pipelines',
    scopeByEmployee = false,
    byName = false,
}: {
    revisionKeys: string[];
    cacheNamespace?: string;
    scopeByEmployee?: boolean;
    byName?: boolean;
    isWrite: boolean;
    employeeId: string | null;
    q: string;
    order: PipelineOrder;
    page: number;
    load: () => Promise<T[]>;
    ids?: (row: T) => string[];
    fields: (row: T, findPerson: (id: string) => PipelineSearchPerson | undefined) => readonly unknown[];
}) {
    const terms = searchKeywords(q);
    if (!terms.length) return paginatePipelineRows<T>([], page, order);

    const revisions = await Promise.all(
        (ids ? [...revisionKeys, CHECKLIST_PEOPLE_SEARCH_REVISION] : revisionKeys).map((key) => getCacheRevision(key)),
    );
    const role = isWrite ? 'write' : 'read';
    const scope = !isWrite || scopeByEmployee ? `${role}:${employeeId}` : role;
    const key = `${cacheNamespace}:search:${SEARCH_CACHE_VERSION}:${revisionKeys[0]}:${scope}:${revisions.join(':')}:${encodeSearchCacheTerm(JSON.stringify(terms))}`;
    const cached = await redisRecord.get(key);
    const rows = cached
        ? (JSON.parse(cached) as T[])
        : await singleFlight(key, async () => {
              const matched = await searchProjectedRecords(
                  `${cacheNamespace}:${revisionKeys[0]}:${scope}`,
                  revisions,
                  terms,
                  async () => {
                      const rows = await load();
                      const employeeIds = ids ? [...new Set(rows.flatMap(ids))] : [];
                      const people = employeeIds.length
                          ? await prisma.employee.findMany({
                                where: { id: { in: employeeIds } },
                                select: { id: true, name: true, designation: true, department: true },
                            })
                          : [];
                      const byId = new Map(people.map((person) => [person.id, person]));
                      return rows.map((record) => ({ record, fields: fields(record, (id) => byId.get(id)) }));
                  },
              );
              await redisRecord.set(key, matched, jitter(REDIS_TTL));
              return matched;
          });
    return paginatePipelineRows(rows, page, order, byName);
}
