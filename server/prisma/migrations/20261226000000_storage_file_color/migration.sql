-- AlterTable
ALTER TABLE "StorageFile" ADD COLUMN "color" VARCHAR(7) CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$');

-- CreateIndex
CREATE INDEX "StorageFile_color_idx" ON "StorageFile"("color");
