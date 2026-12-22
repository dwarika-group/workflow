DROP INDEX IF EXISTS "AttendanceDevice_serial_number_key";
DROP INDEX IF EXISTS "AttendanceDevice_mac_address_key";

ALTER TABLE "AttendanceDevice"
    DROP COLUMN "serial_number",
    DROP COLUMN "mac_address",
    DROP COLUMN "wifi_ssid",
    DROP COLUMN "wifi_password";
