ALTER TABLE "TimetableClosure" ADD COLUMN "employee_id" TEXT;

ALTER TABLE "TimetableClosure" ADD CONSTRAINT "TimetableClosure_employee_id_fkey"
    FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
