DELETE FROM "Attendance" duplicate
USING (
    SELECT id, ROW_NUMBER() OVER (
        PARTITION BY device_id, employee_id, status, checked_at
        ORDER BY created_at ASC, id ASC
    ) AS position
    FROM "Attendance"
) ranked
WHERE duplicate.id = ranked.id AND ranked.position > 1;

CREATE UNIQUE INDEX "Attendance_device_id_employee_id_status_checked_at_key" ON "Attendance"("device_id", "employee_id", "status", "checked_at");
