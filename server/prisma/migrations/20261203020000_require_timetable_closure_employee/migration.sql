BEGIN;

LOCK TABLE "TimetableClosure" IN ACCESS EXCLUSIVE MODE;

ALTER TABLE "TimetableClosure"
    ALTER COLUMN "employee_id" SET NOT NULL,
    DROP CONSTRAINT "TimetableClosure_employee_id_fkey",
    ADD CONSTRAINT "TimetableClosure_employee_id_fkey"
        FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
