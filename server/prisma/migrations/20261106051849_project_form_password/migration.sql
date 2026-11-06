-- AlterEnum
ALTER TYPE "PipelineProjectSettingType" ADD VALUE 'PASSWORD_PROTECT_FORM';

-- AlterTable
ALTER TABLE "PipelineProjectSetting" ADD COLUMN     "password" VARCHAR(25);
