BEGIN;

ALTER TABLE "BroadcastMessage" ADD COLUMN "serial_number" INTEGER;

WITH numbered AS (
    SELECT "id", ROW_NUMBER() OVER (ORDER BY "created_at", "id") AS serial_number
    FROM "BroadcastMessage"
)
UPDATE "BroadcastMessage" AS broadcast
SET "serial_number" = numbered.serial_number
FROM numbered
WHERE broadcast."id" = numbered."id";

CREATE SEQUENCE "BroadcastMessage_serial_number_seq" AS INTEGER
    OWNED BY "BroadcastMessage"."serial_number";
SELECT setval(
    '"BroadcastMessage_serial_number_seq"',
    COALESCE((SELECT MAX("serial_number") + 1 FROM "BroadcastMessage"), 1),
    false
);

ALTER TABLE "BroadcastMessage"
    ALTER COLUMN "serial_number" SET DEFAULT nextval('"BroadcastMessage_serial_number_seq"'),
    ALTER COLUMN "serial_number" SET NOT NULL;

CREATE UNIQUE INDEX "BroadcastMessage_serial_number_key" ON "BroadcastMessage"("serial_number");

COMMIT;
