CREATE TYPE "EmployeeRecordType" AS ENUM ('PHOTO', 'DOCUMENT');

ALTER TABLE "EmployeeRecord" RENAME COLUMN "url" TO "data";

ALTER TABLE "EmployeeRecord"
    ADD COLUMN "type" "EmployeeRecordType" NOT NULL DEFAULT 'DOCUMENT',
    ALTER COLUMN "name" DROP NOT NULL,
    ALTER COLUMN "number" DROP NOT NULL;

ALTER TABLE "EmployeeRecord" ALTER COLUMN "type" DROP DEFAULT;

UPDATE "EmployeeRecord"
SET "data" = substring("data" FROM '(?:^|/)([0-9]{26}\.pdf)(?:/show)?/?$')
WHERE substring("data" FROM '(?:^|/)([0-9]{26}\.pdf)(?:/show)?/?$') IS DISTINCT FROM "data"
    AND substring("data" FROM '(?:^|/)([0-9]{26}\.pdf)(?:/show)?/?$') IS NOT NULL;

INSERT INTO "EmployeeRecord" ("id", "employee_id", "name", "data", "type", "created_at", "updated_at")
SELECT 'c' || substr(md5(random()::text || clock_timestamp()::text || "Employee"."id" || kinds.name), 1, 24),
    "Employee"."id",
    kinds.name,
    substring("Employee"."avatar_url" FROM '(?:^|/)([0-9]{26}\.webp)(?:/show)?/?$'),
    'PHOTO',
    now(),
    now()
FROM "Employee"
CROSS JOIN (VALUES ('Avatar'), ('Photo')) AS kinds(name)
WHERE substring("Employee"."avatar_url" FROM '(?:^|/)([0-9]{26}\.webp)(?:/show)?/?$') IS NOT NULL;

ALTER TABLE "Employee" DROP COLUMN "avatar_url";

CREATE INDEX "EmployeeRecord_employee_id_type_idx" ON "EmployeeRecord"("employee_id", "type");
