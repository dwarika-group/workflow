CREATE INDEX "ChainlistRow_timeline_page_idx" ON "ChainlistRow"("project_id", "blueprint_id", "serial_number", "created_at", "id");
CREATE INDEX "ChainlistRowTask_workspace_doer_idx" ON "ChainlistRowTask"("doer_id", "completed_at", "cancelled_at", "planned_at");
CREATE INDEX "ChainlistRowTask_workspace_step_idx" ON "ChainlistRowTask"("step_id", "completed_at", "cancelled_at", "planned_at");
