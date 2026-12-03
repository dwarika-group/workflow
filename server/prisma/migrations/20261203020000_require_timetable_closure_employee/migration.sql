BEGIN;

LOCK TABLE "TimetableClosure" IN ACCESS EXCLUSIVE MODE;

WITH "legacy_author" AS MATERIALIZED (
    SELECT "id"
    FROM "Employee"
    ORDER BY ("deleted_at" IS NOT NULL), random()
    LIMIT 1
)
UPDATE "TimetableClosure" AS "closure"
SET "employee_id" = "legacy_author"."id"
FROM "legacy_author"
WHERE "closure"."employee_id" IS NULL;

ALTER TABLE "TimetableClosure"
    ALTER COLUMN "employee_id" SET NOT NULL,
    DROP CONSTRAINT "TimetableClosure_employee_id_fkey",
    ADD CONSTRAINT "TimetableClosure_employee_id_fkey"
        FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
