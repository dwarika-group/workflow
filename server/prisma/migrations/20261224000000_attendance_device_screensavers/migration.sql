CREATE TABLE "AttendanceDeviceScreensaver" (
    "id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "data" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceDeviceScreensaver_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AttendanceDeviceScreensaver_device_id_data_key" ON "AttendanceDeviceScreensaver"("device_id", "data");

CREATE INDEX "AttendanceDeviceScreensaver_device_id_created_at_idx" ON "AttendanceDeviceScreensaver"("device_id", "created_at");

ALTER TABLE "AttendanceDeviceScreensaver" ADD CONSTRAINT "AttendanceDeviceScreensaver_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "AttendanceDevice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
