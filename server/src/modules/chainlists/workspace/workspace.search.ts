import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import {
    anySearchTermSql,
    searchDateSql,
    searchFormRecordsSql,
    searchPersonSql,
    searchSerialSql,
    termInWords,
} from 'util/searchSql';
import { TIMEZONE } from 'util/timezone.util';

const fileUploadIs = (values: string[]) => Prisma.sql`EXISTS (
    SELECT 1 FROM "PipelineBlueprintStepSetting" upload
    WHERE upload.step_id = step.id AND upload.name = 'FILE_UPLOAD'
      AND upload.status_enum::text IN (${Prisma.join(values)})
)`;

const hasAttachments = Prisma.sql`EXISTS (
    SELECT 1 FROM "ChainlistRowTaskAttachment" attachment WHERE attachment.task_id = task.id
)`;

const matchesTask = (term: string, pattern: string, chooserIds: string[]) => Prisma.sql`(
    ${searchSerialSql(Prisma.sql`chain_row.serial_number`, term, pattern)}
    OR ${searchFormRecordsSql(Prisma.sql`record.row_id = chain_row.id`, pattern)}
    OR lower(step.name) LIKE ${pattern}
    OR lower(project.name) LIKE ${pattern}
    OR lower(blueprint.name) LIKE ${pattern}
    OR ${searchDateSql(Prisma.sql`task.planned_at`, term, pattern, TIMEZONE, true)}
    OR ${searchDateSql(Prisma.sql`task.completed_at`, term, pattern, TIMEZONE, true)}
    OR ${searchDateSql(Prisma.sql`chain_row.created_at`, term, pattern, TIMEZONE, true)}
    OR lower(task.remarks) LIKE ${pattern}
    OR search_duration(step.duration) LIKE ${pattern}
    ${
        chooserIds.length && termInWords(term, 'doer')
            ? Prisma.sql`OR task.id IN (${Prisma.join(chooserIds)})`
            : Prisma.empty
    }
    ${termInWords(term, 'yes', 'completed') ? Prisma.sql`OR task.completed_at IS NOT NULL` : Prisma.empty}
    ${
        termInWords(term, 'yes')
            ? Prisma.sql`OR (task.completed_at IS NULL AND (${hasAttachments} OR NOT ${fileUploadIs(['BLOCK_YES', 'BLOCK_BOTH'])}))`
            : Prisma.empty
    }
    ${
        termInWords(term, 'no')
            ? Prisma.sql`OR (task.completed_at IS NULL AND (${hasAttachments} OR NOT ${fileUploadIs(['BLOCK_NO', 'BLOCK_BOTH'])}))`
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
          AND (
            project.doer_mode = 'EVERYONE'
            OR (project.doer_mode = 'WHITELIST') = EXISTS (
                SELECT 1 FROM "PipelineProjectDoer" listed
                WHERE listed.project_id = project.id AND listed.doer_id = person.id
            )
          )
          AND ${searchPersonSql(Prisma.sql`person`, pattern)}
    )
)`;

export const findWorkspaceSearchIds = async (
    taskIds: string[],
    chooserIds: string[],
    terms: readonly string[],
): Promise<Set<string>> => {
    if (!taskIds.length) return new Set();
    const rows = await prisma.$queryRaw<{ id: string }[]>`
        SELECT task.id FROM "ChainlistRowTask" task
        JOIN "ChainlistRow" chain_row ON chain_row.id = task.row_id
        JOIN "PipelineBlueprintStep" step ON step.id = task.step_id
        JOIN "PipelineProject" project ON project.id = task.project_id
        JOIN "PipelineBlueprint" blueprint ON blueprint.id = task.blueprint_id
        WHERE task.id IN (${Prisma.join(taskIds)})
          AND ${anySearchTermSql(terms, (term, pattern) => matchesTask(term, pattern, chooserIds))}
    `;
    return new Set(rows.map(({ id }) => id));
};
