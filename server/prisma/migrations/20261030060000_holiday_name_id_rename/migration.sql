-- RenameColumn
ALTER TABLE "TimetableHoliday" RENAME COLUMN "holiday_name_id" TO "name_id";

-- RenameIndex
ALTER INDEX "TimetableHoliday_holiday_name_id_date_key" RENAME TO "TimetableHoliday_name_id_date_key";

-- RenameForeignKey
ALTER TABLE "TimetableHoliday" RENAME CONSTRAINT "TimetableHoliday_holiday_name_id_fkey" TO "TimetableHoliday_name_id_fkey";
