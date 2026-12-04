CREATE INDEX "Attendance_employee_id_device_id_checked_at_idx" ON "Attendance"("employee_id", "device_id", "checked_at");
CREATE INDEX "ChecklistTask_doer_id_planned_at_idx" ON "ChecklistTask"("doer_id", "planned_at");
CREATE INDEX "ChecklistTask_assigner_id_planned_at_idx" ON "ChecklistTask"("assigner_id", "planned_at");
