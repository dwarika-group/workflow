ALTER TABLE "PipelineProjectSetting"
    ADD COLUMN "serial_number_limit" INTEGER CHECK ("serial_number_limit" BETWEEN 1 AND 999999),
    ADD COLUMN "response_deadline" DATE;
