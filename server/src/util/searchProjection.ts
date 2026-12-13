import { Prisma } from '@prisma/client';
import { REDIS_TTL, singleFlight } from 'config/cache.config';
import { prisma } from 'config/database.config';
import { indexSearchFields } from './checklistSearch';

type SearchRecord = { id: string };
type SearchEntry<T> = { record: T; fields: readonly unknown[] };
const WRITE_BATCH_SIZE = 500;

async function ensureSearchProjection<T extends SearchRecord>(
    projectionId: string,
    build: () => Promise<SearchEntry<T>[]>,
) {
    await singleFlight(projectionId, async () => {
        const exists = await prisma.$queryRaw<{ id: string }[]>`
            SELECT id FROM "SearchProjection" WHERE id = ${projectionId} AND expires_at > now()
        `;
        if (exists.length) return;

        const documents = (await build()).map(({ record, fields }) => ({
            record_id: record.id,
            record,
            ...indexSearchFields(fields),
        }));
        await prisma.$transaction(
            async (tx) => {
                await tx.$executeRaw`
                DELETE FROM "SearchProjection" WHERE id = ${projectionId} AND expires_at <= now()
            `;
                const inserted = await tx.$executeRaw`
                INSERT INTO "SearchProjection" (id, expires_at)
                VALUES (${projectionId}, now() + make_interval(secs => ${REDIS_TTL + 60}))
                ON CONFLICT (id) DO NOTHING
            `;
                if (!inserted) return;

                for (let offset = 0; offset < documents.length; offset += WRITE_BATCH_SIZE) {
                    const batch = JSON.stringify(documents.slice(offset, offset + WRITE_BATCH_SIZE));
                    await tx.$executeRaw`
                    INSERT INTO "SearchDocument" (projection_id, record_id, search_text, text_fields, exact_fields, record)
                    SELECT ${projectionId}, record_id, search_text, text_fields, exact_fields, record
                    FROM jsonb_to_recordset(${batch}::jsonb) AS
                        document(record_id text, search_text text, text_fields text[], exact_fields text[], record jsonb)
                `;
                }
            },
            { timeout: 30_000 },
        );
        await prisma.$executeRaw`
            DELETE FROM "SearchProjection"
            WHERE id IN (
                SELECT id FROM "SearchProjection"
                WHERE expires_at <= now()
                ORDER BY expires_at
                LIMIT 16 FOR UPDATE SKIP LOCKED
            )
        `;
    });
}

export async function searchProjectedRecords<T extends SearchRecord>(
    scope: string,
    revisions: string[],
    terms: readonly string[],
    build: () => Promise<SearchEntry<T>[]>,
): Promise<T[]> {
    if (!terms.length || terms.some((term) => term.includes('\0'))) return [];
    const projectionId = JSON.stringify([scope, ...revisions]);
    await ensureSearchProjection(projectionId, build);
    const conditions = terms.map((term) => {
        const pattern = '%' + term.replace(/[\\%_]/g, (character) => '\\' + character) + '%';
        return Prisma.sql`(
            document.search_text LIKE ${pattern}
            AND (${term} = ANY(document.exact_fields) OR EXISTS (
                SELECT 1 FROM unnest(document.text_fields) field WHERE field LIKE ${pattern}
            ))
        )`;
    });
    const matches = await prisma.$queryRaw<{ record: T }[]>`
        SELECT document.record
        FROM "SearchDocument" document
        WHERE document.projection_id = ${projectionId} AND ${Prisma.join(conditions, ' AND ')}
    `;
    return matches.map(({ record }) => record);
}
