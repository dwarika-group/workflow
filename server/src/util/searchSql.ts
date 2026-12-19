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

const zoneLiteral = (timeZone: string) => Prisma.raw(`'${timeZone.replace(/'/g, "''")}'`);

const localDateTermsSql = (local: Prisma.Sql) => [
    Prisma.sql`to_char(${local}, 'DD')`,
    Prisma.sql`to_char(${local}, 'FMMM')`,
    Prisma.sql`to_char(${local}, 'MM')`,
    Prisma.sql`to_char(${local}, 'DD/MM')`,
    Prisma.sql`to_char(${local}, 'DD/MM/YYYY')`,
    Prisma.sql`to_char(${local}, 'YYYY-MM-DD')`,
];

export const searchDateSql = (column: Prisma.Sql, term: string, pattern: string, timeZone: string, clock = false) => {
    const local = Prisma.sql`(${column} AT TIME ZONE 'UTC' AT TIME ZONE ${timeZone})`;
    const clockTerms = clock
        ? [Prisma.sql`to_char(${local}, 'HH24:MI')`, Prisma.sql`to_char(${local}, 'DD/MM HH24:MI')`]
        : [];
    return Prisma.sql`(
        lower(to_char(${local}, 'FMDay FMMonth FMDD YYYY')) LIKE ${pattern}
        OR lower(to_char(${local}, 'Dy Mon FMDD, YYYY')) LIKE ${pattern}
        OR ${term} IN (${Prisma.join([...localDateTermsSql(local), ...clockTerms])})
    )`;
};

export const searchIndexedDateSql = (column: Prisma.Sql, term: string, pattern: string, timeZone?: string) => {
    const local = timeZone ? Prisma.sql`(${column} AT TIME ZONE 'UTC' AT TIME ZONE ${zoneLiteral(timeZone)})` : column;
    const day = timeZone ? Prisma.sql`${local}::date` : column;
    return Prisma.sql`(
        checklist_search_date(${day}) LIKE ${pattern}
        OR lower(to_char(${local}, 'Dy Mon FMDD, YYYY')) LIKE ${pattern}
        OR ${term} IN (${Prisma.join(localDateTermsSql(local))})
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
