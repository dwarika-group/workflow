import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { TIMEZONE } from 'util/timezone.util';

export type ChecklistSearchKind = 'unplanned' | 'repeating' | 'delegated';

const priorities = ['HIGH', 'MEDIUM', 'LOW'] as const;

const matchesTerm = (term: string) => {
    const pattern = '%' + term.replace(/[\\%_]/g, (character) => '\\' + character) + '%';
    const matchingPriorities = priorities.filter((priority) => priority.toLowerCase().includes(term));
    return Prisma.sql`(
        lower(task.name) LIKE ${pattern}
        OR checklist_search_date(task.planned_at) LIKE ${pattern}
        OR checklist_search_date((task.completed_at AT TIME ZONE 'UTC' AT TIME ZONE ${TIMEZONE})::date) LIKE ${pattern}
        OR checklist_search_date((task.verified_at AT TIME ZONE 'UTC' AT TIME ZONE ${TIMEZONE})::date) LIKE ${pattern}
        ${
            matchingPriorities.length
                ? Prisma.sql`OR task.priority IN (${Prisma.join(matchingPriorities.map((priority) => Prisma.sql`${priority}::"ChecklistPriority"`))})`
                : Prisma.empty
        }
        OR EXISTS (
            SELECT 1 FROM "Employee" employee
            WHERE employee.id IN (task.assigner_id, task.doer_id)
              AND (lower(employee.name) LIKE ${pattern}
                OR lower(employee.designation) LIKE ${pattern}
                OR lower(employee.department) LIKE ${pattern})
        )
    )`;
};

export const findChecklistSearchIds = async (
    employeeId: string,
    kind: ChecklistSearchKind,
    terms: readonly string[],
    order: string,
    taskId?: string,
): Promise<string[]> => {
    const scope =
        kind === 'delegated'
            ? Prisma.sql`task.assigner_id = ${employeeId} AND task.doer_id <> ${employeeId}`
            : Prisma.sql`task.doer_id = ${employeeId} AND task.repeating_id IS ${kind === 'unplanned' ? Prisma.sql`NULL` : Prisma.sql`NOT NULL`}`;
    const direction = order === 'OLDEST' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT task.id FROM "ChecklistTask" task
        WHERE ${scope}
          ${taskId ? Prisma.sql`AND task.id = ${taskId}` : Prisma.empty}
          AND ${Prisma.join(terms.map(matchesTerm), ' AND ')}
        ORDER BY task.planned_at ${direction}, task.id ${direction}
    `;
    return rows.map(({ id }) => id);
};
