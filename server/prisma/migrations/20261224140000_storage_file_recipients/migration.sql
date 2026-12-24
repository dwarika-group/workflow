-- RenameTable
ALTER TABLE "StorageFileShare" RENAME TO "StorageFileRecipient";

-- RenameColumn
ALTER TABLE "StorageFileRecipient" RENAME COLUMN "employee_id" TO "recipient_id";

-- RenamePrimaryKey
ALTER TABLE "StorageFileRecipient" RENAME CONSTRAINT "StorageFileShare_pkey" TO "StorageFileRecipient_pkey";

-- RenameForeignKey
ALTER TABLE "StorageFileRecipient" RENAME CONSTRAINT "StorageFileShare_file_id_fkey" TO "StorageFileRecipient_file_id_fkey";

-- RenameForeignKey
ALTER TABLE "StorageFileRecipient" RENAME CONSTRAINT "StorageFileShare_employee_id_fkey" TO "StorageFileRecipient_recipient_id_fkey";

-- RenameIndex
ALTER INDEX "StorageFileShare_file_id_employee_id_key" RENAME TO "StorageFileRecipient_file_id_recipient_id_key";

-- RenameIndex
ALTER INDEX "StorageFileShare_employee_id_created_at_idx" RENAME TO "StorageFileRecipient_recipient_id_created_at_idx";

-- RenameIndex
ALTER INDEX "StorageFileShare_created_at_idx" RENAME TO "StorageFileRecipient_created_at_idx";

-- RenameIndex
ALTER INDEX "StorageFileShare_updated_at_idx" RENAME TO "StorageFileRecipient_updated_at_idx";
