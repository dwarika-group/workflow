-- RenameColumn
ALTER TABLE "PipelineBlueprint" RENAME COLUMN "form_schema" TO "form";

-- RenameEnumValue
ALTER TYPE "PipelineBlueprintStepSettingType" RENAME VALUE 'INDEPENDENT_SCHEMA' TO 'INDEPENDENT_FORM';
