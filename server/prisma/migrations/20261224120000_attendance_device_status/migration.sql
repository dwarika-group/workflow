CREATE TYPE "AttendanceDeviceStatus" AS ENUM ('ENABLED', 'DISABLED');

ALTER TABLE "AttendanceDevice" ADD COLUMN "status" "AttendanceDeviceStatus" NOT NULL DEFAULT 'ENABLED';

ALTER TABLE "AttendanceDevice" ALTER COLUMN "status" DROP DEFAULT;
