import { Prisma } from '@prisma/client';
import { prisma } from 'config/database.config';
import { FREQUENCY_LABEL } from 'util/repeatDay';
import {
    anySearchTermSql,
    searchDateSql,
    searchPersonSql,
    searchStepSummarySql,
    stepFlagSql,
    termInWords,
} from 'util/searchSql';
import { TIMEZONE } from 'util/timezone.util';

const dates = (term: string, pattern: string, ...columns: Prisma.Sql[]) =>
    Prisma.join(
        columns.map((column) => searchDateSql(column, term, pattern, TIMEZONE)),
        ' OR ',
    );

const familySql = (roots: Prisma.Sql) => Prisma.sql`
    family (root_id, blueprint_id) AS (
        SELECT root.id, root.id FROM "PipelineBlueprint" root WHERE root.id IN (${roots})
        UNION
        SELECT family.root_id, link_step.link_blueprint_id
        FROM family
        JOIN "PipelineBlueprintStep" link_step ON link_step.blueprint_id = family.blueprint_id
        WHERE link_step.type = 'LINK' AND link_step.link_blueprint_id IS NOT NULL
    ),
    family_form (root_id, blueprint_id) AS (
        SELECT member.root_id, member.blueprint_id FROM family member
        WHERE (
            member.blueprint_id = member.root_id
            OR EXISTS (
                SELECT 1 FROM family parent
                JOIN "PipelineBlueprintStep" link_step ON link_step.blueprint_id = parent.blueprint_id
                WHERE parent.root_id = member.root_id
                  AND link_step.type = 'LINK'
                  AND link_step.link_blueprint_id = member.blueprint_id
                  AND ${stepFlagSql(Prisma.sql`link_step`, 'INDEPENDENT_FORM')}
            )
        )
        AND EXISTS (SELECT 1 FROM "PipelineBlueprintStep" step WHERE step.blueprint_id = member.blueprint_id)
    ),
    family_doer (root_id, doer_id) AS (
        SELECT DISTINCT member.root_id, assignee.doer_id FROM family member
        JOIN "PipelineBlueprintStep" step ON step.blueprint_id = member.blueprint_id
        JOIN "PipelineBlueprintStepDoer" assignee ON assignee.step_id = step.id
    )
`;

const blueprintStepDoers = (blueprintId: Prisma.Sql) => Prisma.sql`(
    SELECT assignee.doer_id FROM "PipelineBlueprintStep" step
    JOIN "PipelineBlueprintStepDoer" assignee ON assignee.step_id = step.id
    WHERE step.blueprint_id = ${blueprintId}
)`;

const personIn = (ids: Prisma.Sql, pattern: string) => Prisma.sql`EXISTS (
    SELECT 1 FROM "Employee" person WHERE person.id IN ${ids} AND ${searchPersonSql(Prisma.sql`person`, pattern)}
)`;

const toIdSet = (rows: { id: string }[]) => new Set(rows.map(({ id }) => id));

const matchesBlueprint = (term: string, pattern: string) => Prisma.sql`(
    lower(blueprint.name) LIKE ${pattern}
    OR lower(blueprint.description) LIKE ${pattern}
    OR EXISTS (
        SELECT 1 FROM "PipelineProject" project
        WHERE project.blueprint_id = blueprint.id AND lower(project.name) LIKE ${pattern}
    )
    OR ${dates(term, pattern, Prisma.sql`blueprint.created_at`, Prisma.sql`blueprint.updated_at`)}
    OR (
        SELECT CASE WHEN count(*) > 0 THEN count(*)::text || ' parent' || CASE WHEN count(*) = 1 THEN '' ELSE 's' END END
        FROM "PipelineBlueprintStep" parent_step WHERE parent_step.link_blueprint_id = blueprint.id
    ) LIKE ${pattern}
    OR EXISTS (
        SELECT 1 FROM "PipelineBlueprintStep" parent_step
        JOIN "PipelineBlueprint" parent ON parent.id = parent_step.blueprint_id
        WHERE parent_step.link_blueprint_id = blueprint.id AND lower(parent.name) LIKE ${pattern}
    )
    OR EXISTS (
        SELECT 1 FROM "PipelineBlueprintStep" step
        LEFT JOIN "PipelineBlueprint" linked ON linked.id = step.link_blueprint_id
        WHERE step.blueprint_id = blueprint.id AND (
            ${searchStepSummarySql(Prisma.sql`step`, term, pattern)}
            OR lower(linked.name) LIKE ${pattern}
            OR ${personIn(Prisma.sql`(SELECT assignee.doer_id FROM "PipelineBlueprintStepDoer" assignee WHERE assignee.step_id = step.id)`, pattern)}
        )
    )
)`;

export const findBlueprintSearchIds = async (ids: string[], terms: readonly string[]) =>
    ids.length
        ? toIdSet(
              await prisma.$queryRaw<{ id: string }[]>`
                SELECT blueprint.id FROM "PipelineBlueprint" blueprint
                WHERE blueprint.id IN (${Prisma.join(ids)}) AND ${anySearchTermSql(terms, matchesBlueprint)}
            `,
          )
        : new Set<string>();

const matchesProject = (term: string, pattern: string) => Prisma.sql`(
    lower(project.name) LIKE ${pattern}
    OR lower(root.name) LIKE ${pattern}
    OR EXISTS (
        SELECT 1 FROM family_form form
        JOIN "PipelineBlueprint" form_blueprint ON form_blueprint.id = form.blueprint_id
        WHERE form.root_id = project.blueprint_id AND lower(form_blueprint.name) LIKE ${pattern}
    )
    OR project.start_number::text LIKE ${pattern}
    OR ${personIn(blueprintStepDoers(Prisma.sql`project.blueprint_id`), pattern)}
    OR ${personIn(Prisma.sql`(SELECT listed.doer_id FROM "PipelineProjectDoer" listed WHERE listed.project_id = project.id)`, pattern)}
    OR ${dates(term, pattern, Prisma.sql`project.created_at`, Prisma.sql`project.updated_at`)}
)`;

export const findProjectSearchIds = async (ids: string[], terms: readonly string[]) => {
    if (!ids.length) return new Set<string>();
    const roots = Prisma.sql`SELECT blueprint_id FROM "PipelineProject" WHERE id IN (${Prisma.join(ids)})`;
    return toIdSet(
        await prisma.$queryRaw<{ id: string }[]>`
            WITH RECURSIVE ${familySql(roots)}
            SELECT project.id FROM "PipelineProject" project
            JOIN "PipelineBlueprint" root ON root.id = project.blueprint_id
            WHERE project.id IN (${Prisma.join(ids)}) AND ${anySearchTermSql(terms, matchesProject)}
        `,
    );
};

const matchesRepeating = (term: string, pattern: string) => {
    const frequencies = Object.entries(FREQUENCY_LABEL)
        .filter(([frequency, label]) => termInWords(term, frequency.toLowerCase(), label.toLowerCase()))
        .map(([frequency]) => frequency);
    return Prisma.sql`(
        lower(repeating.name) LIKE ${pattern}
        OR lower(blueprint.name) LIKE ${pattern}
        OR lower(project.name) LIKE ${pattern}
        ${frequencies.length ? Prisma.sql`OR repeating.frequency::text IN (${Prisma.join(frequencies)})` : Prisma.empty}
        OR ${personIn(blueprintStepDoers(Prisma.sql`repeating.blueprint_id`), pattern)}
        OR ${dates(term, pattern, Prisma.sql`repeating.starts_at`, Prisma.sql`repeating.created_at`)}
    )`;
};

export const findRepeatingSearchIds = async (ids: string[], terms: readonly string[]) =>
    ids.length
        ? toIdSet(
              await prisma.$queryRaw<{ id: string }[]>`
                SELECT repeating.id FROM "PipelineRepeating" repeating
                JOIN "PipelineBlueprint" blueprint ON blueprint.id = repeating.blueprint_id
                JOIN "PipelineProject" project ON project.id = repeating.project_id
                WHERE repeating.id IN (${Prisma.join(ids)}) AND ${anySearchTermSql(terms, matchesRepeating)}
            `,
          )
        : new Set<string>();

const formFields = Prisma.sql`jsonb_array_elements(
    CASE WHEN jsonb_typeof(form_blueprint.form::jsonb) = 'array' THEN form_blueprint.form::jsonb ELSE '[]'::jsonb END
)`;

const matchesFormCard = (term: string, pattern: string) => Prisma.sql`(
    lower(project.name) LIKE ${pattern}
    OR lower(form_blueprint.name) LIKE ${pattern}
    OR EXISTS (
        SELECT 1 FROM "Employee" person
        WHERE ${searchPersonSql(Prisma.sql`person`, pattern)}
          AND CASE project.doer_mode
            WHEN 'WHITELIST' THEN person.id IN (
                SELECT listed.doer_id FROM "PipelineProjectDoer" listed WHERE listed.project_id = project.id
            )
            ELSE person.id IN (
                SELECT family_doer.doer_id FROM family_doer WHERE family_doer.root_id = project.blueprint_id
            ) AND (project.doer_mode = 'EVERYONE' OR person.id NOT IN (
                SELECT listed.doer_id FROM "PipelineProjectDoer" listed WHERE listed.project_id = project.id
            ))
          END
    )
    OR ${dates(term, pattern, Prisma.sql`project.created_at`, Prisma.sql`project.updated_at`)}
    OR EXISTS (
        SELECT 1 FROM "PipelineBlueprintStep" step
        WHERE step.blueprint_id = form_blueprint.id AND lower(step.name) LIKE ${pattern}
    )
    OR EXISTS (
        SELECT 1 FROM ${formFields} field
        WHERE lower(field->>'label') LIKE ${pattern}
           OR lower(field->>'hint') LIKE ${pattern}
           OR EXISTS (
                SELECT 1 FROM jsonb_array_elements_text(
                    CASE WHEN jsonb_typeof(field->'options') = 'array' THEN field->'options' ELSE '[]'::jsonb END
                ) option
                WHERE lower(option) LIKE ${pattern}
           )
    )
    OR (CASE WHEN EXISTS (
        SELECT 1 FROM "PipelineProjectSetting" setting
        WHERE setting.project_id = project.id AND setting.blueprint_id = form_blueprint.id
          AND setting.name = 'INTERNAL_FORM_ENABLED' AND setting.status
    ) THEN 'accepting responses' ELSE 'closed' END) LIKE ${pattern}
)`;

export const findFormCardSearchIds = async (
    cards: readonly { project_id: string; blueprint: { id: string } }[],
    terms: readonly string[],
) => {
    if (!cards.length) return new Set<string>();
    const projectIds = cards.map(({ project_id }) => project_id);
    const blueprintIds = cards.map(({ blueprint }) => blueprint.id);
    const roots = Prisma.sql`SELECT blueprint_id FROM "PipelineProject" WHERE id IN (${Prisma.join([...new Set(projectIds)])})`;
    const rows = await prisma.$queryRaw<{ id: string }[]>`
        WITH RECURSIVE ${familySql(roots)}
        SELECT card.project_id || ':' || card.blueprint_id AS id
        FROM unnest(${projectIds}::text[], ${blueprintIds}::text[]) AS card (project_id, blueprint_id)
        JOIN "PipelineProject" project ON project.id = card.project_id
        JOIN "PipelineBlueprint" form_blueprint ON form_blueprint.id = card.blueprint_id
        WHERE ${anySearchTermSql(terms, matchesFormCard)}
    `;
    return toIdSet(rows);
};
