BEGIN;

LOCK TABLE "PerformanceDiscredit" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM "PerformanceDiscredit" WHERE "deductor_id" IS NULL) THEN
        RAISE EXCEPTION 'Discredits without a recorded deductor must be attributed to their actual issuer before this migration.';
    END IF;
END $$;

ALTER TABLE "PerformanceDiscredit"
    ALTER COLUMN "deductor_id" SET NOT NULL,
    DROP CONSTRAINT "PerformanceDiscredit_deductor_id_fkey",
    ADD CONSTRAINT "PerformanceDiscredit_deductor_id_fkey"
        FOREIGN KEY ("deductor_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
