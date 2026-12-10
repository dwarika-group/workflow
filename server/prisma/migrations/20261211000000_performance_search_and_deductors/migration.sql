BEGIN;

LOCK TABLE "PerformanceDiscredit" IN ACCESS EXCLUSIVE MODE;

CREATE TABLE "PerformanceDiscredit_new" (
    "id" TEXT NOT NULL,
    "deductor_id" TEXT,
    "deductee_id" TEXT NOT NULL,
    "note" VARCHAR(100) NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 5,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL
);

INSERT INTO "PerformanceDiscredit_new" ("id", "deductee_id", "note", "points", "created_at", "updated_at")
SELECT "id", "employee_id", "note", "points", "created_at", "updated_at" FROM "PerformanceDiscredit";

DROP TABLE "PerformanceDiscredit";
ALTER TABLE "PerformanceDiscredit_new" RENAME TO "PerformanceDiscredit";
ALTER TABLE "PerformanceDiscredit"
    ADD CONSTRAINT "PerformanceDiscredit_pkey" PRIMARY KEY ("id"),
    ADD CONSTRAINT "PerformanceDiscredit_deductor_id_fkey"
        FOREIGN KEY ("deductor_id") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "PerformanceDiscredit_deductee_id_fkey"
        FOREIGN KEY ("deductee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "PerformanceDiscredit_deductee_page_idx" ON "PerformanceDiscredit"("deductee_id", "created_at", "id");
CREATE INDEX "PerformanceDiscredit_deductor_id_idx" ON "PerformanceDiscredit"("deductor_id");
CREATE INDEX "PerformanceDiscredit_note_trgm_idx" ON "PerformanceDiscredit" USING GIN (lower(note) gin_trgm_ops);
CREATE INDEX "PerformanceDiscredit_points_trgm_idx" ON "PerformanceDiscredit" USING GIN (('-' || abs(points)::text || ' points') gin_trgm_ops);
CREATE INDEX "PerformanceDiscredit_day_trgm_idx" ON "PerformanceDiscredit" USING GIN
    (checklist_search_date((created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) gin_trgm_ops);

COMMIT;
