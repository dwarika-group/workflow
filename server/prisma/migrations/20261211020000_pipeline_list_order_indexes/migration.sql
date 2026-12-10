CREATE INDEX "PipelineBlueprint_created_at_id_idx" ON "PipelineBlueprint"("created_at", "id");
DROP INDEX "PipelineBlueprint_created_at_idx";

CREATE INDEX "PipelineProject_created_at_id_idx" ON "PipelineProject"("created_at", "id");
DROP INDEX "PipelineProject_created_at_idx";

CREATE INDEX "PipelineRepeating_created_at_id_idx" ON "PipelineRepeating"("created_at", "id");
DROP INDEX "PipelineRepeating_created_at_idx";
