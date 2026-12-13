CREATE TABLE "SearchProjection" (
    "id" TEXT PRIMARY KEY,
    "expires_at" TIMESTAMPTZ NOT NULL
);

CREATE INDEX "SearchProjection_expires_at_idx" ON "SearchProjection" ("expires_at");

CREATE TABLE "SearchDocument" (
    "projection_id" TEXT NOT NULL REFERENCES "SearchProjection" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "record_id" TEXT NOT NULL,
    "search_text" TEXT NOT NULL,
    "text_fields" TEXT[] NOT NULL,
    "exact_fields" TEXT[] NOT NULL,
    "record" JSONB NOT NULL,
    PRIMARY KEY ("projection_id", "record_id")
);

CREATE INDEX "SearchDocument_search_text_idx"
    ON "SearchDocument" USING GIN ("search_text" gin_trgm_ops);

CREATE INDEX "ChecklistTask_completed_at_search_idx" ON "ChecklistTask" USING GIN
    (checklist_search_date((completed_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) gin_trgm_ops);
CREATE INDEX "ChecklistTask_verified_at_search_idx" ON "ChecklistTask" USING GIN
    (checklist_search_date((verified_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) gin_trgm_ops);
