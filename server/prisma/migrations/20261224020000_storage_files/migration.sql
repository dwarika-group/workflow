ALTER TABLE "Employee" ADD COLUMN "storage" INTEGER CHECK ("storage" >= 1);

ALTER TABLE "EmployeePermission" ADD COLUMN "amount" INTEGER CHECK ("amount" >= 1);

ALTER TABLE "EmployeePermission" ADD CONSTRAINT "EmployeePermission_storage_amount_check" CHECK (("name" = 'STORAGE') = ("amount" IS NOT NULL));

CREATE TABLE "StorageFile" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "mime" VARCHAR(100) NOT NULL,
    "size" INTEGER NOT NULL,
    "public" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorageFile_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "StorageFile_size_check" CHECK ("size" >= 0)
);

CREATE TABLE "StorageFileShare" (
    "id" TEXT NOT NULL,
    "file_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StorageFileShare_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StorageFile_employee_id_data_key" ON "StorageFile"("employee_id", "data");

CREATE INDEX "StorageFile_employee_id_created_at_id_idx" ON "StorageFile"("employee_id", "created_at", "id");

CREATE INDEX "StorageFile_data_idx" ON "StorageFile"("data");

CREATE INDEX "StorageFile_name_idx" ON "StorageFile"("name");

CREATE INDEX "StorageFile_mime_idx" ON "StorageFile"("mime");

CREATE INDEX "StorageFile_size_idx" ON "StorageFile"("size");

CREATE INDEX "StorageFile_public_idx" ON "StorageFile"("public");

CREATE INDEX "StorageFile_created_at_id_idx" ON "StorageFile"("created_at", "id");

CREATE INDEX "StorageFile_updated_at_idx" ON "StorageFile"("updated_at");

CREATE INDEX "StorageFile_name_search_idx" ON "StorageFile" USING GIN (lower(name) gin_trgm_ops);

CREATE INDEX "StorageFile_mime_search_idx" ON "StorageFile" USING GIN (lower(mime) gin_trgm_ops);

CREATE INDEX "StorageFile_created_day_search_idx" ON "StorageFile" USING GIN (checklist_search_date((created_at AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Kolkata')::date) gin_trgm_ops);

CREATE UNIQUE INDEX "StorageFileShare_file_id_employee_id_key" ON "StorageFileShare"("file_id", "employee_id");

CREATE INDEX "StorageFileShare_employee_id_created_at_idx" ON "StorageFileShare"("employee_id", "created_at");

CREATE INDEX "StorageFileShare_created_at_idx" ON "StorageFileShare"("created_at");

CREATE INDEX "StorageFileShare_updated_at_idx" ON "StorageFileShare"("updated_at");

ALTER TABLE "StorageFile" ADD CONSTRAINT "StorageFile_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "StorageFileShare" ADD CONSTRAINT "StorageFileShare_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "StorageFile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorageFileShare" ADD CONSTRAINT "StorageFileShare_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
