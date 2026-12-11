CREATE INDEX "BroadcastMessage_effective_at_id_idx"
    ON "BroadcastMessage" (COALESCE(executed_at, scheduled_at, created_at), id);
CREATE INDEX "BroadcastMessage_employee_id_idx" ON "BroadcastMessage" (employee_id);
CREATE INDEX "Broadcast_employee_id_idx" ON "Broadcast" (employee_id);
CREATE INDEX "BroadcastMessage_message_search_idx"
    ON "BroadcastMessage" USING GIN (lower(message) gin_trgm_ops);
CREATE INDEX "BroadcastMessage_created_day_search_idx"
    ON "BroadcastMessage" USING GIN (checklist_search_date((created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) gin_trgm_ops);
CREATE INDEX "BroadcastMessage_scheduled_day_search_idx"
    ON "BroadcastMessage" USING GIN (checklist_search_date((scheduled_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) gin_trgm_ops);
CREATE INDEX "BroadcastMessage_executed_day_search_idx"
    ON "BroadcastMessage" USING GIN (checklist_search_date((executed_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) gin_trgm_ops);
CREATE INDEX "Employee_phone_search_idx" ON "Employee" USING GIN (lower(phone) gin_trgm_ops);
CREATE INDEX "Employee_email_search_idx" ON "Employee" USING GIN (lower(email) gin_trgm_ops);
