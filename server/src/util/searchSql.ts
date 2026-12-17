import { Prisma } from '@prisma/client';

export const anySearchTermSql = (
    terms: readonly string[],
    matchesTerm: (term: string, pattern: string) => Prisma.Sql,
): Prisma.Sql => {
    if (!terms.length) return Prisma.sql`FALSE`;
    const matches = terms.map((term) => matchesTerm(term, '%' + term.replace(/[\\%_]/g, '\\$&') + '%'));
    return Prisma.sql`(${Prisma.join(matches, ' OR ')})`;
};

export const termInWords = (term: string, ...words: string[]): boolean => words.some((word) => word.includes(term));

export const searchDateSql = (column: Prisma.Sql, term: string, pattern: string, timeZone: string, clock = false) => {
    const local = Prisma.sql`(${column} AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})`;
    return Prisma.sql`(
        lower(to_char(${local}, 'FMDay FMMonth FMDD YYYY')) LIKE ${pattern}
        OR lower(to_char(${local}, 'Dy Mon FMDD, YYYY')) LIKE ${pattern}
        OR ${term} IN (
            to_char(${local}, 'DD'),
            to_char(${local}, 'FMMM'),
            to_char(${local}, 'MM'),
            to_char(${local}, 'DD/MM'),
            to_char(${local}, 'DD/MM/YYYY'),
            to_char(${local}, 'YYYY-MM-DD')
            ${clock ? Prisma.sql`, to_char(${local}, 'HH24:MI'), to_char(${local}, 'DD/MM HH24:MI')` : Prisma.empty}
        )
    )`;
};

export const searchSerialSql = (column: Prisma.Sql, term: string, pattern: string) =>
    Prisma.sql`(${column}::text LIKE ${pattern} OR '#' || ${column}::text = ${term})`;

export const searchPersonSql = (person: Prisma.Sql, pattern: string) => Prisma.sql`(
    lower(${person}.name) LIKE ${pattern}
    OR lower(${person}.designation) LIKE ${pattern}
    OR lower(${person}.department) LIKE ${pattern}
)`;

export const stepFlagSql = (step: Prisma.Sql, name: string) => Prisma.sql`EXISTS (
    SELECT 1 FROM "PipelineBlueprintStepSetting" flag
    WHERE flag.step_id = ${step}.id AND flag.name = ${name}::"PipelineBlueprintStepSettingType" AND flag.status_bool
)`;

export const searchStepSummarySql = (step: Prisma.Sql, term: string, pattern: string) => Prisma.sql`(
    lower(${step}.name) LIKE ${pattern}
    OR 'step ' || (${step}.position + 1)::text LIKE ${pattern}
    OR (${step}.position + 1)::text LIKE ${pattern}
    OR (CASE
        WHEN ${step}.type = 'LINK' THEN CASE WHEN ${stepFlagSql(step, 'ASYNC_MODE')} THEN 'async' ELSE 'sync' END
        WHEN ${stepFlagSql(step, 'UTILITY_MODE')} THEN 'async'
        ELSE search_duration(${step}.duration)
    END) LIKE ${pattern}
    ${termInWords(term, 'system') ? Prisma.sql`OR ${step}.type = 'LINK'` : Prisma.empty}
    ${
        termInWords(term, 'unassigned')
            ? Prisma.sql`OR (${step}.type <> 'LINK' AND NOT EXISTS (
                SELECT 1 FROM "PipelineBlueprintStepDoer" assignee WHERE assignee.step_id = ${step}.id
            ))`
            : Prisma.empty
    }
    OR (
        SELECT CASE WHEN count(*) > 1 THEN '+ ' || (count(*) - 1)::text || ' others' END
        FROM "PipelineBlueprintStepDoer" assignee WHERE assignee.step_id = ${step}.id
    ) LIKE ${pattern}
)`;

export const searchFormRecordsSql = (owner: Prisma.Sql, pattern: string) => Prisma.sql`EXISTS (
    SELECT 1 FROM "ChainlistFormRecord" record
    WHERE ${owner}
      AND record.type NOT IN ('PHOTO', 'DOCUMENT')
      AND (
        lower(record.name) LIKE ${pattern}
        OR lower(record.data) LIKE ${pattern}
        OR (record.type = 'DURATION' AND record.data ~ '^[0-9]{1,9}$' AND search_duration(record.data::int) LIKE ${pattern})
      )
)`;
