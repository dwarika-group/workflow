CREATE TYPE "ChainlistRowTaskAttachmentType" AS ENUM ('PHOTO', 'DOCUMENT', 'LOCATION');

CREATE TABLE "ChainlistRowTaskAttachment" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "type" "ChainlistRowTaskAttachmentType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChainlistRowTaskAttachment_pkey" PRIMARY KEY ("id")
);

INSERT INTO "ChainlistRowTaskAttachment" ("id", "task_id", "data", "type", "created_at", "updated_at")
SELECT 'c' || substr(md5(t."id" || ':' || items.position::text), 1, 24),
    t."id",
    CASE
        WHEN items.item->>'type' = 'location' THEN '[' || to_jsonb(
            round((items.item->>'lat')::numeric, 6)::text || ', ' || round((items.item->>'lng')::numeric, 6)::text
        )::text || ',"",""]'
        ELSE coalesce(items.item->>'name', items.item->>'url')
    END,
    CASE items.item->>'type'
        WHEN 'photo' THEN 'PHOTO'::"ChainlistRowTaskAttachmentType"
        WHEN 'document' THEN 'DOCUMENT'::"ChainlistRowTaskAttachmentType"
        ELSE 'LOCATION'::"ChainlistRowTaskAttachmentType"
    END,
    t."created_at" + items.position * interval '1 millisecond',
    t."updated_at"
FROM "ChainlistRowTask" t
CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(t."attachments") = 'array' THEN t."attachments" ELSE '[]'::jsonb END
) WITH ORDINALITY AS items(item, position)
WHERE items.item->>'type' IN ('photo', 'document', 'location')
    AND CASE
        WHEN items.item->>'type' = 'location' THEN items.item ? 'lat' AND items.item ? 'lng'
        ELSE coalesce(items.item->>'name', items.item->>'url') IS NOT NULL
    END;

ALTER TABLE "ChainlistRowTask" DROP COLUMN "attachments";

CREATE INDEX "ChainlistRowTaskAttachment_task_id_type_idx" ON "ChainlistRowTaskAttachment"("task_id", "type");

CREATE INDEX "ChainlistRowTaskAttachment_data_idx" ON "ChainlistRowTaskAttachment"("data");

ALTER TABLE "ChainlistRowTaskAttachment" ADD CONSTRAINT "ChainlistRowTaskAttachment_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "ChainlistRowTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;
