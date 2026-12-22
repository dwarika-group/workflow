-- DropIndex
DROP INDEX "PipelineRepeating_project_id_frequency_key";

-- CreateIndex
CREATE INDEX "PipelineRepeating_project_id_frequency_idx" ON "PipelineRepeating"("project_id", "frequency");
