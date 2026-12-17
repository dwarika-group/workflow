CREATE TYPE "ChainlistFormRecordType" AS ENUM ('OPTION', 'NUMBER', 'TEXT', 'PHOTO', 'DOCUMENT', 'LOCATION', 'DURATION', 'SERIAL');

CREATE TABLE "ChainlistFormRecord" (
    "id" TEXT NOT NULL,
    "row_id" TEXT,
    "link_id" TEXT,
    "name" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "type" "ChainlistFormRecordType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChainlistFormRecord_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ChainlistFormRecord_owner_check" CHECK (num_nonnulls("row_id", "link_id") = 1)
);

WITH owners AS (
    SELECT r."id" AS row_id, NULL::text AS link_id, r."form_data", r."created_at", r."updated_at"
    FROM "ChainlistRow" r
    UNION ALL
    SELECT NULL::text, l."id", l."form_data", l."created_at", l."updated_at"
    FROM "ChainlistRowTaskLink" l
),
fields AS (
    SELECT o.row_id, o.link_id, o."created_at", o."updated_at", f.field, f.position AS field_position,
        CASE f.field->>'type'
            WHEN 'options' THEN 'OPTION'
            WHEN 'number' THEN 'NUMBER'
            WHEN 'text' THEN 'TEXT'
            WHEN 'photos' THEN 'PHOTO'
            WHEN 'documents' THEN 'DOCUMENT'
            WHEN 'location' THEN 'LOCATION'
            WHEN 'duration' THEN 'DURATION'
            WHEN 'serial' THEN 'SERIAL'
        END AS type
    FROM owners o
    CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(o."form_data") = 'array' THEN o."form_data" ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS f(field, position)
    WHERE jsonb_typeof(f.field) = 'object' AND jsonb_typeof(f.field->'label') = 'string'
),
records AS (
    SELECT row_id, link_id, "created_at", "updated_at", field->>'label' AS name, files.file->>'name' AS data, type,
        field_position * 1000 + files.position AS position
    FROM fields
    CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(field->'data') = 'array' THEN field->'data' ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS files(file, position)
    WHERE type IN ('PHOTO', 'DOCUMENT') AND jsonb_typeof(files.file->'name') = 'string'
    UNION ALL
    SELECT row_id, link_id, "created_at", "updated_at", field->>'label',
        CASE
            WHEN jsonb_typeof(field->'data') = 'array' THEN (
                SELECT '[' || coalesce(string_agg(to_jsonb(part.value)::text, ',' ORDER BY part.position), '') || ']'
                FROM jsonb_array_elements_text(field->'data') WITH ORDINALITY AS part(value, position)
            )
            ELSE coalesce(field->>'data', '')
        END,
        type,
        field_position * 1000
    FROM fields
    WHERE type IS NOT NULL AND type NOT IN ('PHOTO', 'DOCUMENT')
)
INSERT INTO "ChainlistFormRecord" ("id", "row_id", "link_id", "name", "data", "type", "created_at", "updated_at")
SELECT 'c' || substr(md5(coalesce(row_id, link_id) || ':' || position::text), 1, 24),
    row_id,
    link_id,
    name,
    data,
    type::"ChainlistFormRecordType",
    "created_at" + position * interval '1 millisecond',
    "updated_at"
FROM records;

ALTER TABLE "ChainlistRow" DROP COLUMN "form_data";

ALTER TABLE "ChainlistRowTaskLink" DROP COLUMN "form_data";

CREATE INDEX "ChainlistFormRecord_row_id_name_idx" ON "ChainlistFormRecord"("row_id", "name");

CREATE INDEX "ChainlistFormRecord_link_id_name_idx" ON "ChainlistFormRecord"("link_id", "name");

CREATE INDEX "ChainlistFormRecord_data_idx" ON "ChainlistFormRecord" USING HASH ("data");

ALTER TABLE "ChainlistFormRecord" ADD CONSTRAINT "ChainlistFormRecord_row_id_fkey" FOREIGN KEY ("row_id") REFERENCES "ChainlistRow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ChainlistFormRecord" ADD CONSTRAINT "ChainlistFormRecord_link_id_fkey" FOREIGN KEY ("link_id") REFERENCES "ChainlistRowTaskLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;
