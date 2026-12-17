CREATE TYPE "PipelineBlueprintStepRecordType" AS ENUM ('FORMULA', 'FORM_LINK');

CREATE TABLE "PipelineBlueprintStepRecord" (
    "id" TEXT NOT NULL,
    "step_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "type" "PipelineBlueprintStepRecordType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineBlueprintStepRecord_pkey" PRIMARY KEY ("id")
);

INSERT INTO "PipelineBlueprintStepSetting" ("id", "step_id", "name", "status_bool", "created_at", "updated_at")
SELECT
    'c' || substr(md5(s."id" || ':' || flags.name::text), 1, 24),
    s."id",
    flags.name,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "PipelineBlueprintStep" s
CROSS JOIN LATERAL (
    SELECT 'COMPUTED_COLUMNS'::"PipelineBlueprintStepSettingType" AS name
    WHERE s."type" = 'LINK'
        AND jsonb_typeof(s."formula_data") = 'array'
        AND EXISTS (
            SELECT 1 FROM "PipelineBlueprintStepSetting" f
            WHERE f."step_id" = s."id" AND f."name" = 'INDEPENDENT_FORM' AND f."status_bool"
        )
    UNION ALL
    SELECT 'FORM_SUBMIT'::"PipelineBlueprintStepSettingType"
    WHERE s."type" = 'STEP'
        AND jsonb_typeof(s."setting_form_submit") = 'array'
        AND jsonb_array_length(s."setting_form_submit") > 0
) AS flags
ON CONFLICT ("step_id", "name") DO UPDATE SET "status_bool" = true;

WITH items AS (
    SELECT s."id" AS step_id, 'FORMULA'::"PipelineBlueprintStepRecordType" AS type,
        entry.item->>'label' AS name, entry.item->>'formula' AS data, entry.position
    FROM "PipelineBlueprintStep" s
    CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(s."formula_data") = 'array' THEN s."formula_data" ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS entry(item, position)
    WHERE s."type" = 'LINK'
    UNION ALL
    SELECT s."id", 'FORM_LINK'::"PipelineBlueprintStepRecordType",
        entry.item->>'label', entry.item->>'form', entry.position
    FROM "PipelineBlueprintStep" s
    CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(s."setting_form_submit") = 'array' THEN s."setting_form_submit" ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS entry(item, position)
    WHERE s."type" = 'STEP'
)
INSERT INTO "PipelineBlueprintStepRecord" ("id", "step_id", "name", "data", "type", "created_at", "updated_at")
SELECT
    'c' || substr(md5(items.step_id || ':' || items.type::text || ':' || items.position::text), 1, 24),
    items.step_id,
    items.name,
    items.data,
    items.type,
    CURRENT_TIMESTAMP + (items.position * INTERVAL '1 millisecond'),
    CURRENT_TIMESTAMP
FROM items
WHERE items.name IS NOT NULL AND items.data IS NOT NULL;

ALTER TABLE "PipelineBlueprintStep" DROP COLUMN "formula_data";
ALTER TABLE "PipelineBlueprintStep" DROP COLUMN "setting_form_submit";

CREATE INDEX "PipelineBlueprintStepRecord_step_id_type_idx" ON "PipelineBlueprintStepRecord"("step_id", "type");

ALTER TABLE "PipelineBlueprintStepRecord" ADD CONSTRAINT "PipelineBlueprintStepRecord_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "PipelineBlueprintStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;
