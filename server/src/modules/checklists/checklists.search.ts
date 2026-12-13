import { FREQUENCY_LABEL } from 'util/repeatDay';
import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { TIMEZONE } from 'util/timezone.util';

export type ChecklistSearchKind = 'unplanned' | 'repeating' | 'delegated';

const priorities = ['HIGH', 'MEDIUM', 'LOW'] as const;

const searchDate = (column: Prisma.Sql) =>
    TIMEZONE === 'Asia/Kolkata'
        ? Prisma.sql`checklist_search_date((${column} AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date)`
        : Prisma.sql`checklist_search_date((${column} AT TIME ZONE 'UTC' AT TIME ZONE ${TIMEZONE})::date)`;

const matchesTerm = (term: string, today: string, kind: ChecklistSearchKind) => {
    const pattern = '%' + term.replace(/[\\%_]/g, (character) => '\\' + character) + '%';
    const matchingPriorities = priorities.filter((priority) => priority.toLowerCase().includes(term));
    const frequencies = Object.entries(FREQUENCY_LABEL)
        .filter(([, label]) => label.toLowerCase().includes(term))
        .map(([frequency]) => frequency);
    const finished =
        kind === 'delegated' ? Prisma.sql`task.verified_at IS NOT NULL` : Prisma.sql`task.completed_at IS NOT NULL`;
    return Prisma.sql`(
        lower(task.name) LIKE ${pattern}
        OR checklist_search_date(task.planned_at) LIKE ${pattern}
        OR lower(to_char(task.planned_at, 'Dy Mon FMDD, YYYY')) LIKE ${pattern}
        OR to_char(task.planned_at, 'DD') = ${term}
        OR to_char(task.planned_at, 'DD/MM/YYYY') = ${term}
        OR task.planned_at::text = ${term}
        OR lower(COALESCE(rule.remarks, task.remarks)) LIKE ${pattern}
        OR (CASE
            WHEN ${finished} THEN 'completed'
            WHEN task.completed_at IS NOT NULL THEN ${kind === 'delegated' ? 'verify' : 'verifying'}
            ELSE 'complete'
        END) LIKE ${pattern}
        OR (NOT (${finished}) AND CASE
            WHEN task.planned_at < ${today}::date THEN 'overdue'
            WHEN task.planned_at = ${today}::date THEN 'due today'
            WHEN task.planned_at = ${today}::date + 1 THEN '1 day left'
            ELSE (task.planned_at - ${today}::date)::text || ' days left'
        END LIKE ${pattern})
        ${
            kind === 'repeating' && frequencies.length
                ? Prisma.sql`OR rule.frequency::text IN (${Prisma.join(frequencies)})`
                : Prisma.empty
        }
        ${kind !== 'repeating' && 'once'.includes(term) ? Prisma.sql`OR TRUE` : Prisma.empty}
        ${'self assigned'.includes(term) ? Prisma.sql`OR task.assigner_id = task.doer_id` : Prisma.empty}
        ${
            ['high priority', 'medium priority'].some((label) => label.includes(term))
                ? Prisma.sql`OR task.priority::text IN (${Prisma.join(
                      ['HIGH', 'MEDIUM'].filter((priority) => `${priority.toLowerCase()} priority`.includes(term)),
                  )})`
                : Prisma.empty
        }
        OR ${searchDate(Prisma.sql`task.completed_at`)} LIKE ${pattern}
        OR ${searchDate(Prisma.sql`task.verified_at`)} LIKE ${pattern}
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
    taskId: string | undefined,
    today: string,
): Promise<string[]> => {
    const scope =
        kind === 'delegated'
            ? Prisma.sql`task.assigner_id = ${employeeId} AND task.doer_id <> ${employeeId}`
            : Prisma.sql`task.doer_id = ${employeeId} AND task.repeating_id IS ${kind === 'unplanned' ? Prisma.sql`NULL` : Prisma.sql`NOT NULL`}`;
    const direction = order === 'OLDEST' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT task.id FROM "ChecklistTask" task
        LEFT JOIN "ChecklistTaskRepeating" rule ON rule.id = task.repeating_id
        WHERE ${scope}
          ${taskId ? Prisma.sql`AND task.id = ${taskId}` : Prisma.empty}
          AND ${Prisma.join(
              terms.map((term) => matchesTerm(term, today, kind)),
              ' AND ',
          )}
        ORDER BY task.planned_at ${direction}, task.id ${direction}
    `;
    return rows.map(({ id }) => id);
};
