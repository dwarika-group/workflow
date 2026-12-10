ALTER TABLE "ChecklistTaskRepeating"
ADD COLUMN "remarks" VARCHAR(300),
ADD COLUMN "executed_at" TIMESTAMP(3);

UPDATE "ChecklistTaskRepeating" SET "executed_at" = "updated_at";

UPDATE "ChecklistTaskRepeating" AS blueprint
SET "remarks" = notes."remarks"
FROM (
    SELECT DISTINCT ON ("repeating_id") "repeating_id", "remarks"
    FROM "ChecklistTask"
    WHERE "repeating_id" IS NOT NULL AND "remarks" IS NOT NULL
    ORDER BY "repeating_id", "updated_at" DESC, "id" DESC
) AS notes
WHERE blueprint."id" = notes."repeating_id";

UPDATE "ChecklistTask" SET "remarks" = NULL WHERE "repeating_id" IS NOT NULL AND "remarks" IS NOT NULL;
