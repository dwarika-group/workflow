import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import {
    anySearchTermSql,
    searchDateSql,
    searchFormRecordsSql,
    searchPersonSql,
    searchSerialSql,
    searchStepSummarySql,
    termInWords,
} from 'util/searchSql';
import { TIMEZONE } from 'util/timezone.util';

const matchesTask = (term: string, pattern: string) => Prisma.sql`EXISTS (
    SELECT 1 FROM "ChainlistRowTask" task
    JOIN "PipelineBlueprintStep" step ON step.id = task.step_id
    LEFT JOIN "ChainlistRowTaskLink" link ON link.row_task_id = task.id
    WHERE task.row_id = chain_row.id AND (
        ${searchDateSql(Prisma.sql`task.planned_at`, term, pattern, TIMEZONE, true)}
        OR ${searchDateSql(Prisma.sql`task.completed_at`, term, pattern, TIMEZONE, true)}
        OR ${searchDateSql(Prisma.sql`task.cancelled_at`, term, pattern, TIMEZONE, true)}
        OR ${searchFormRecordsSql(Prisma.sql`record.link_id = link.id`, pattern)}
        OR ${searchSerialSql(Prisma.sql`link.serial_number`, term, pattern)}
        OR lower(task.remarks) LIKE ${pattern}
        OR ${searchStepSummarySql(Prisma.sql`step`, term, pattern)}
        OR EXISTS (
            SELECT 1 FROM "PipelineBlueprintStepRecord" form_link
            WHERE form_link.step_id = step.id AND form_link.type = 'FORM_LINK' AND lower(form_link.name) LIKE ${pattern}
        )
        ${termInWords(term, 'yes', 'completed') ? Prisma.sql`OR task.completed_at IS NOT NULL` : Prisma.empty}
        ${
            termInWords(term, 'no', 'cancelled')
                ? Prisma.sql`OR (task.completed_at IS NULL AND task.cancelled_at IS NOT NULL)`
                : Prisma.empty
        }
        ${
            termInWords(term, 'skipped')
                ? Prisma.sql`OR (task.cancelled_at IS NOT NULL AND task.planned_at IS NULL)`
                : Prisma.empty
        }
        OR EXISTS (
            SELECT 1 FROM "Employee" person
            WHERE person.deleted_at IS NULL
              AND (
                person.id = task.doer_id
                OR (task.doer_id IS NULL AND person.id IN (
                    SELECT assignee.doer_id FROM "PipelineBlueprintStepDoer" assignee WHERE assignee.step_id = step.id
                ))
              )
              AND ${searchPersonSql(Prisma.sql`person`, pattern)}
        )
    )
)`;

const matchesRow = (term: string, pattern: string) => Prisma.sql`(
    ${searchSerialSql(Prisma.sql`chain_row.serial_number`, term, pattern)}
    OR lower(project.name) LIKE ${pattern}
    OR lower(project_blueprint.name) LIKE ${pattern}
    OR lower(blueprint.name) LIKE ${pattern}
    OR ${searchFormRecordsSql(Prisma.sql`record.row_id = chain_row.id`, pattern)}
    OR ${searchDateSql(Prisma.sql`chain_row.created_at`, term, pattern, TIMEZONE, true)}
    OR ${matchesTask(term, pattern)}
)`;

export const findTimelineSearchRows = (
    projectId: string,
    blueprintIds: string[],
    terms: readonly string[],
    order: string,
): Promise<{ id: string; blueprint_id: string }[]> => {
    const direction = order === 'OLDEST' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    return prisma.$queryRaw<{ id: string; blueprint_id: string }[]>`
        SELECT chain_row.id, chain_row.blueprint_id FROM "ChainlistRow" chain_row
        JOIN "PipelineProject" project ON project.id = chain_row.project_id
        JOIN "PipelineBlueprint" project_blueprint ON project_blueprint.id = project.blueprint_id
        JOIN "PipelineBlueprint" blueprint ON blueprint.id = chain_row.blueprint_id
        WHERE chain_row.project_id = ${projectId}
          AND chain_row.blueprint_id IN (${Prisma.join(blueprintIds)})
          AND ${anySearchTermSql(terms, matchesRow)}
        ORDER BY chain_row.serial_number ${direction}, chain_row.created_at ${direction}, chain_row.id ${direction}
    `;
};
