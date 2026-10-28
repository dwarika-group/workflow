-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "PermissionStatus" AS ENUM ('READ', 'WRITE');

-- CreateEnum
CREATE TYPE "PermissionModule" AS ENUM ('CHECKLISTS', 'CHAINLISTS', 'PIPELINES', 'EMPLOYEES', 'BROADCASTS', 'PERFORMANCE', 'ATTENDANCE', 'TIMETABLES');

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE', 'OTHER');

-- CreateEnum
CREATE TYPE "Qualification" AS ENUM ('SECONDARY', 'INTERMEDIATE', 'DIPLOMA', 'BACHELORS', 'MASTERS', 'DOCTORATE');

-- CreateEnum
CREATE TYPE "Department" AS ENUM ('ADMINISTRATION', 'CUSTOMER_SUPPORT', 'DESIGN', 'ENGINEERING', 'FINANCE', 'HUMAN_RESOURCES', 'INFORMATION_TECHNOLOGY', 'LEGAL', 'MANAGEMENT', 'MARKETING', 'OPERATIONS', 'PURCHASE', 'SALES', 'OTHER');

-- CreateEnum
CREATE TYPE "BloodGroup" AS ENUM ('A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG');

-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED');

-- CreateEnum
CREATE TYPE "Nationality" AS ENUM ('ALGERIAN', 'ANGOLAN', 'BENINESE', 'BOTSWANAN', 'BURKINABE', 'BURUNDIAN', 'CABO_VERDEAN', 'CAMEROONIAN', 'CENTRAL_AFRICAN', 'CHADIAN', 'COMORAN', 'CONGOLESE', 'CONGOLESE_DRC', 'DJIBOUTIAN', 'EGYPTIAN', 'EQUATORIAL_GUINEAN', 'ERITREAN', 'SWATI', 'ETHIOPIAN', 'GABONESE', 'GAMBIAN', 'GHANAIAN', 'GUINEAN', 'GUINEA_BISSAUAN', 'IVORIAN', 'KENYAN', 'BASOTHO', 'LIBERIAN', 'LIBYAN', 'MALAGASY', 'MALAWIAN', 'MALIAN', 'MAURITANIAN', 'MAURITIAN', 'MOROCCAN', 'MOZAMBICAN', 'NAMIBIAN', 'NIGERIEN', 'NIGERIAN', 'RWANDAN', 'SAO_TOMEAN', 'SENEGALESE', 'SEYCHELLOIS', 'SIERRA_LEONEAN', 'SOMALI', 'SOUTH_AFRICAN', 'SOUTH_SUDANESE', 'SUDANESE', 'TANZANIAN', 'TOGOLESE', 'TUNISIAN', 'UGANDAN', 'ZAMBIAN', 'ZIMBABWEAN', 'ANTIGUAN_BARBUDAN', 'ARGENTINE', 'BAHAMIAN', 'BARBADIAN', 'BELIZEAN', 'BOLIVIAN', 'BRAZILIAN', 'CANADIAN', 'CHILEAN', 'COLOMBIAN', 'COSTA_RICAN', 'CUBAN', 'DOMINICAN', 'DOMINICAN_REPUBLIC_NATIONAL', 'ECUADORIAN', 'SALVADORAN', 'GRENADIAN', 'GUATEMALAN', 'GUYANESE', 'HAITIAN', 'HONDURAN', 'JAMAICAN', 'MEXICAN', 'NICARAGUAN', 'PANAMANIAN', 'PARAGUAYAN', 'PERUVIAN', 'KITTITIAN_NEVISIAN', 'SAINT_LUCIAN', 'VINCENTIAN', 'SURINAMESE', 'TRINIDADIAN_TOBAGONIAN', 'AMERICAN', 'URUGUAYAN', 'VENEZUELAN', 'AFGHAN', 'ARMENIAN', 'AZERBAIJANI', 'BAHRAINI', 'BANGLADESHI', 'BHUTANESE', 'BRUNEIAN', 'CAMBODIAN', 'CHINESE', 'CYPRIOT', 'GEORGIAN', 'INDIAN', 'INDONESIAN', 'IRANIAN', 'IRAQI', 'ISRAELI', 'JAPANESE', 'JORDANIAN', 'KAZAKHSTANI', 'KUWAITI', 'KYRGYZ', 'LAOTIAN', 'LEBANESE', 'MALAYSIAN', 'MALDIVIAN', 'MONGOLIAN', 'BURMESE', 'NEPALI', 'NORTH_KOREAN', 'OMANI', 'PAKISTANI', 'PALESTINIAN', 'FILIPINO', 'QATARI', 'SAUDI', 'SINGAPOREAN', 'SOUTH_KOREAN', 'SRI_LANKAN', 'SYRIAN', 'TAJIK', 'THAI', 'EAST_TIMORESE', 'TURKISH', 'TURKMEN', 'EMIRATI', 'UZBEK', 'VIETNAMESE', 'YEMENI', 'ALBANIAN', 'ANDORRAN', 'AUSTRIAN', 'BELARUSIAN', 'BELGIAN', 'BOSNIAN_HERZEGOVINIAN', 'BULGARIAN', 'CROATIAN', 'CZECH', 'DANISH', 'ESTONIAN', 'FINNISH', 'FRENCH', 'GERMAN', 'GREEK', 'HUNGARIAN', 'ICELANDIC', 'IRISH', 'ITALIAN', 'LATVIAN', 'LIECHTENSTEINER', 'LITHUANIAN', 'LUXEMBOURGISH', 'MALTESE', 'MOLDOVAN', 'MONACAN', 'MONTENEGRIN', 'DUTCH', 'MACEDONIAN', 'NORWEGIAN', 'POLISH', 'PORTUGUESE', 'ROMANIAN', 'RUSSIAN', 'SAMMARINESE', 'SERBIAN', 'SLOVAK', 'SLOVENIAN', 'SPANISH', 'SWEDISH', 'SWISS', 'UKRAINIAN', 'BRITISH', 'VATICAN', 'AUSTRALIAN', 'FIJIAN', 'I_KIRIBATI', 'MARSHALLESE', 'MICRONESIAN', 'NAURUAN', 'NEW_ZEALANDER', 'PALAUAN', 'PAPUA_NEW_GUINEAN', 'SAMOAN', 'SOLOMON_ISLANDER', 'TONGAN', 'TUVALUAN', 'VANUATUAN', 'OTHER');

-- CreateEnum
CREATE TYPE "Religion" AS ENUM ('HINDU', 'MUSLIM', 'CHRISTIAN', 'SIKH', 'BUDDHIST', 'JAIN', 'PARSI', 'JEWISH', 'BAHAI', 'SHINTO', 'TAOIST', 'CONFUCIAN', 'PAGAN', 'RASTAFARIAN', 'SPIRITUAL_NOT_RELIGIOUS', 'AGNOSTIC', 'ATHEIST', 'NONE', 'OTHER');

-- CreateEnum
CREATE TYPE "EmployeeMemberType" AS ENUM ('FATHER', 'MOTHER', 'SPOUSE', 'CHILD');

-- CreateEnum
CREATE TYPE "EmployeeSettingType" AS ENUM ('IS_OWNER', 'BIRTHDAY_WISH', 'GENERATE_ATTENDANCE');

-- CreateEnum
CREATE TYPE "EmployeeAddressType" AS ENUM ('CURRENT', 'PERMANENT', 'OFFICE', 'MAILING');

-- CreateEnum
CREATE TYPE "EmployeeAccountType" AS ENUM ('SALARY', 'SAVINGS', 'CURRENT', 'NRI', 'JOINT');

-- CreateEnum
CREATE TYPE "TimetableStatus" AS ENUM ('HALF_DAY', 'CLOSED');

-- CreateEnum
CREATE TYPE "TimetableLeaveStatus" AS ENUM ('HALF_DAY', 'LEAVE', 'ON_DUTY');

-- CreateEnum
CREATE TYPE "TimetableHolidayStatus" AS ENUM ('OPEN', 'HALF_DAY', 'CLOSED');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('IN', 'OUT');

-- CreateEnum
CREATE TYPE "RecurringFrequency" AS ENUM ('DAILY', 'WEEKLY', 'FORTNIGHTLY', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUALLY');

-- CreateEnum
CREATE TYPE "ChainlistStepType" AS ENUM ('STEP', 'LINK');

-- CreateEnum
CREATE TYPE "PipelineProjectDoerMode" AS ENUM ('EVERYONE', 'WHITELIST', 'BLACKLIST');

-- CreateEnum
CREATE TYPE "PipelineBlueprintStepSettingType" AS ENUM ('ASYNC_MODE', 'INHERIT_TIME', 'EXAMINE_TIMETABLE', 'NOTIFY_DOERS', 'CHOOSE_DOER', 'REMARKS', 'RECORD_LOCATION', 'ADDITIONAL_DURATION', 'UTILITY_MODE', 'INDEPENDENT_SCHEMA', 'FILE_UPLOAD', 'YES_ACTION', 'NO_ACTION', 'SKIP_ACTION');

-- CreateEnum
CREATE TYPE "PipelineProjectSettingType" AS ENUM ('INTERNAL_FORM_ENABLED', 'EXTERNAL_FORM_ENABLED');

-- CreateEnum
CREATE TYPE "PipelineSettingStatus" AS ENUM ('DISABLED', 'OPTIONAL', 'BLOCK_YES', 'BLOCK_NO', 'BLOCK_BOTH', 'CONTINUE_NEXT', 'CONTINUE_JUMP', 'PREVIOUS_PURGE', 'RESTART_PURGE', 'RESTART_DUPLICATE', 'STOP');

-- CreateEnum
CREATE TYPE "ChecklistPriority" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "avatar_url" TEXT,
    "note" TEXT,
    "name" VARCHAR(100) NOT NULL,
    "phone_code" VARCHAR(5) NOT NULL,
    "phone" VARCHAR(15) NOT NULL,
    "designation" VARCHAR(100) NOT NULL,
    "email" VARCHAR(100) NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "working_hours" INTEGER NOT NULL,
    "break_duration" INTEGER NOT NULL,
    "gender" "Gender" NOT NULL,
    "qualification" "Qualification" NOT NULL,
    "department" "Department" NOT NULL,
    "blood_group" "BloodGroup" NOT NULL,
    "marital_status" "MaritalStatus",
    "nationality" "Nationality",
    "religion" "Religion",
    "birth_date" DATE,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeRecord" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "name" VARCHAR(50) NOT NULL,
    "number" VARCHAR(50) NOT NULL,
    "url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeMember" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "phone_code" VARCHAR(5),
    "phone" VARCHAR(25),
    "email" VARCHAR(100),
    "type" "EmployeeMemberType" NOT NULL,
    "gender" "Gender" NOT NULL,
    "blood_group" "BloodGroup",
    "qualification" "Qualification",
    "nationality" "Nationality",
    "religion" "Religion",
    "birth_date" DATE,
    "anniversary_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeAddress" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "address" VARCHAR(250) NOT NULL,
    "type" "EmployeeAddressType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeAddress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeAccount" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "account_name" VARCHAR(100) NOT NULL,
    "bank_name" VARCHAR(100) NOT NULL,
    "account_no" VARCHAR(50) NOT NULL,
    "ifsc_no" VARCHAR(25) NOT NULL,
    "branch_name" VARCHAR(100) NOT NULL,
    "branch_city" VARCHAR(100) NOT NULL,
    "account_type" "EmployeeAccountType" NOT NULL DEFAULT 'SALARY',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeSetting" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "name" "EmployeeSettingType" NOT NULL,
    "status" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BroadcastMessage" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "message" VARCHAR(1000) NOT NULL,
    "frequency" "RecurringFrequency",
    "cc_family" BOOLEAN NOT NULL DEFAULT false,
    "scheduled_at" TIMESTAMP(3),
    "executed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BroadcastMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Broadcast" (
    "id" TEXT NOT NULL,
    "broadcast_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Broadcast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimetableWeek" (
    "id" TEXT NOT NULL,
    "day" INTEGER NOT NULL,
    "status" "TimetableHolidayStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableWeek_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimetableHolidayName" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableHolidayName_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimetableHoliday" (
    "id" TEXT NOT NULL,
    "holiday_name_id" TEXT NOT NULL,
    "status" "TimetableHolidayStatus" NOT NULL DEFAULT 'CLOSED',
    "date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimetableClosure" (
    "id" TEXT NOT NULL,
    "note" VARCHAR(100) NOT NULL,
    "status" "TimetableStatus" NOT NULL DEFAULT 'CLOSED',
    "date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableClosure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TimetableLeave" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "note" VARCHAR(100) NOT NULL,
    "status" "TimetableLeaveStatus" NOT NULL DEFAULT 'LEAVE',
    "date" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TimetableLeave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeePermission" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "name" "PermissionModule" NOT NULL,
    "status" "PermissionStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChecklistTask" (
    "id" TEXT NOT NULL,
    "repeating_id" TEXT,
    "assigner_id" TEXT NOT NULL,
    "doer_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "priority" "ChecklistPriority" NOT NULL DEFAULT 'LOW',
    "planned_at" DATE NOT NULL,
    "completed_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChecklistTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChecklistTaskRepeating" (
    "id" TEXT NOT NULL,
    "doer_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "priority" "ChecklistPriority" NOT NULL DEFAULT 'LOW',
    "frequency" "RecurringFrequency" NOT NULL,
    "starts_at" DATE NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChecklistTaskRepeating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineBlueprint" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(250) NOT NULL,
    "form_schema" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineBlueprint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineBlueprintStep" (
    "id" TEXT NOT NULL,
    "blueprint_id" TEXT NOT NULL,
    "link_blueprint_id" TEXT,
    "name" VARCHAR(100) NOT NULL,
    "color" VARCHAR(7),
    "position" INTEGER NOT NULL,
    "duration" INTEGER NOT NULL,
    "type" "ChainlistStepType" NOT NULL DEFAULT 'STEP',
    "formula_data" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineBlueprintStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineBlueprintStepSetting" (
    "id" TEXT NOT NULL,
    "step_id" TEXT NOT NULL,
    "step_jump_id" TEXT,
    "name" "PipelineBlueprintStepSettingType" NOT NULL,
    "status_enum" "PipelineSettingStatus",
    "status_bool" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineBlueprintStepSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineBlueprintStepDoer" (
    "id" TEXT NOT NULL,
    "step_id" TEXT NOT NULL,
    "doer_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineBlueprintStepDoer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineProject" (
    "id" TEXT NOT NULL,
    "blueprint_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "start_number" INTEGER DEFAULT 1,
    "doer_mode" "PipelineProjectDoerMode" NOT NULL DEFAULT 'EVERYONE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineProjectSetting" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "blueprint_id" TEXT NOT NULL,
    "name" "PipelineProjectSettingType" NOT NULL,
    "status" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineProjectSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineProjectDoer" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "doer_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineProjectDoer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainlistRow" (
    "id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "blueprint_id" TEXT NOT NULL,
    "row_task_id" TEXT,
    "form_data" JSONB,
    "serial_number" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChainlistRow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainlistRowTask" (
    "id" TEXT NOT NULL,
    "row_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "blueprint_id" TEXT NOT NULL,
    "step_id" TEXT NOT NULL,
    "doer_id" TEXT,
    "remarks" VARCHAR(250),
    "attachments" JSONB,
    "planned_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "returned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChainlistRowTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChainlistRowTaskLink" (
    "id" TEXT NOT NULL,
    "row_task_id" TEXT NOT NULL,
    "form_data" JSONB,
    "serial_number" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChainlistRowTaskLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PipelineRepeating" (
    "id" TEXT NOT NULL,
    "blueprint_id" TEXT NOT NULL,
    "project_id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "frequency" "RecurringFrequency" NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PipelineRepeating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttendanceDevice" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "timezone" VARCHAR(50) NOT NULL,
    "serial_number" VARCHAR(50) NOT NULL,
    "mac_address" VARCHAR(25) NOT NULL,
    "wifi_ssid" VARCHAR(100) NOT NULL,
    "wifi_password" VARCHAR(250) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "device_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "checked_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeActivity" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "route" VARCHAR(250) NOT NULL,
    "executed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PerformanceDiscredit" (
    "id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "note" VARCHAR(100) NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 5,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PerformanceDiscredit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Employee_phone_key" ON "Employee"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");

-- CreateIndex
CREATE INDEX "Employee_created_at_idx" ON "Employee"("created_at");

-- CreateIndex
CREATE INDEX "Employee_deleted_at_created_at_idx" ON "Employee"("deleted_at", "created_at");

-- CreateIndex
CREATE INDEX "EmployeeRecord_employee_id_name_idx" ON "EmployeeRecord"("employee_id", "name");

-- CreateIndex
CREATE INDEX "EmployeeMember_employee_id_type_idx" ON "EmployeeMember"("employee_id", "type");

-- CreateIndex
CREATE INDEX "EmployeeAddress_employee_id_type_idx" ON "EmployeeAddress"("employee_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeAccount_account_no_key" ON "EmployeeAccount"("account_no");

-- CreateIndex
CREATE INDEX "EmployeeAccount_employee_id_account_type_idx" ON "EmployeeAccount"("employee_id", "account_type");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeSetting_employee_id_name_key" ON "EmployeeSetting"("employee_id", "name");

-- CreateIndex
CREATE INDEX "BroadcastMessage_scheduled_at_idx" ON "BroadcastMessage"("scheduled_at");

-- CreateIndex
CREATE INDEX "BroadcastMessage_created_at_idx" ON "BroadcastMessage"("created_at");

-- CreateIndex
CREATE INDEX "BroadcastMessage_executed_at_idx" ON "BroadcastMessage"("executed_at");

-- CreateIndex
CREATE UNIQUE INDEX "Broadcast_broadcast_id_employee_id_key" ON "Broadcast"("broadcast_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "TimetableWeek_day_key" ON "TimetableWeek"("day");

-- CreateIndex
CREATE UNIQUE INDEX "TimetableHolidayName_name_key" ON "TimetableHolidayName"("name");

-- CreateIndex
CREATE INDEX "TimetableHoliday_date_idx" ON "TimetableHoliday"("date");

-- CreateIndex
CREATE UNIQUE INDEX "TimetableHoliday_holiday_name_id_date_key" ON "TimetableHoliday"("holiday_name_id", "date");

-- CreateIndex
CREATE INDEX "TimetableClosure_date_idx" ON "TimetableClosure"("date");

-- CreateIndex
CREATE INDEX "TimetableLeave_employee_id_date_idx" ON "TimetableLeave"("employee_id", "date");

-- CreateIndex
CREATE INDEX "TimetableLeave_date_idx" ON "TimetableLeave"("date");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeePermission_employee_id_name_key" ON "EmployeePermission"("employee_id", "name");

-- CreateIndex
CREATE INDEX "ChecklistTask_doer_id_repeating_id_verified_at_planned_at_idx" ON "ChecklistTask"("doer_id", "repeating_id", "verified_at", "planned_at");

-- CreateIndex
CREATE INDEX "ChecklistTask_doer_id_completed_at_verified_at_planned_at_idx" ON "ChecklistTask"("doer_id", "completed_at", "verified_at", "planned_at");

-- CreateIndex
CREATE INDEX "ChecklistTask_assigner_id_verified_at_planned_at_idx" ON "ChecklistTask"("assigner_id", "verified_at", "planned_at");

-- CreateIndex
CREATE INDEX "ChecklistTask_completed_at_verified_at_idx" ON "ChecklistTask"("completed_at", "verified_at");

-- CreateIndex
CREATE UNIQUE INDEX "ChecklistTask_repeating_id_planned_at_key" ON "ChecklistTask"("repeating_id", "planned_at");

-- CreateIndex
CREATE INDEX "ChecklistTaskRepeating_doer_id_starts_at_idx" ON "ChecklistTaskRepeating"("doer_id", "starts_at");

-- CreateIndex
CREATE INDEX "ChecklistTaskRepeating_doer_id_frequency_starts_at_idx" ON "ChecklistTaskRepeating"("doer_id", "frequency", "starts_at");

-- CreateIndex
CREATE INDEX "PipelineBlueprint_created_at_idx" ON "PipelineBlueprint"("created_at");

-- CreateIndex
CREATE INDEX "PipelineBlueprintStep_type_idx" ON "PipelineBlueprintStep"("type");

-- CreateIndex
CREATE INDEX "PipelineBlueprintStep_link_blueprint_id_idx" ON "PipelineBlueprintStep"("link_blueprint_id");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineBlueprintStep_blueprint_id_position_key" ON "PipelineBlueprintStep"("blueprint_id", "position");

-- CreateIndex
CREATE INDEX "PipelineBlueprintStepSetting_step_jump_id_idx" ON "PipelineBlueprintStepSetting"("step_jump_id");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineBlueprintStepSetting_step_id_name_key" ON "PipelineBlueprintStepSetting"("step_id", "name");

-- CreateIndex
CREATE INDEX "PipelineBlueprintStepDoer_doer_id_idx" ON "PipelineBlueprintStepDoer"("doer_id");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineBlueprintStepDoer_step_id_doer_id_key" ON "PipelineBlueprintStepDoer"("step_id", "doer_id");

-- CreateIndex
CREATE INDEX "PipelineProject_created_at_idx" ON "PipelineProject"("created_at");

-- CreateIndex
CREATE INDEX "PipelineProject_blueprint_id_created_at_idx" ON "PipelineProject"("blueprint_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineProjectSetting_project_id_blueprint_id_name_key" ON "PipelineProjectSetting"("project_id", "blueprint_id", "name");

-- CreateIndex
CREATE INDEX "PipelineProjectDoer_doer_id_idx" ON "PipelineProjectDoer"("doer_id");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineProjectDoer_project_id_doer_id_key" ON "PipelineProjectDoer"("project_id", "doer_id");

-- CreateIndex
CREATE UNIQUE INDEX "ChainlistRow_row_task_id_key" ON "ChainlistRow"("row_task_id");

-- CreateIndex
CREATE INDEX "ChainlistRow_project_id_serial_number_idx" ON "ChainlistRow"("project_id", "serial_number");

-- CreateIndex
CREATE INDEX "ChainlistRow_blueprint_id_project_id_serial_number_idx" ON "ChainlistRow"("blueprint_id", "project_id", "serial_number");

-- CreateIndex
CREATE INDEX "ChainlistRowTask_project_id_idx" ON "ChainlistRowTask"("project_id");

-- CreateIndex
CREATE INDEX "ChainlistRowTask_step_id_idx" ON "ChainlistRowTask"("step_id");

-- CreateIndex
CREATE INDEX "ChainlistRowTask_doer_id_cancelled_at_planned_at_idx" ON "ChainlistRowTask"("doer_id", "cancelled_at", "planned_at");

-- CreateIndex
CREATE INDEX "ChainlistRowTask_blueprint_id_completed_at_cancelled_at_pla_idx" ON "ChainlistRowTask"("blueprint_id", "completed_at", "cancelled_at", "planned_at");

-- CreateIndex
CREATE UNIQUE INDEX "ChainlistRowTask_row_id_step_id_key" ON "ChainlistRowTask"("row_id", "step_id");

-- CreateIndex
CREATE UNIQUE INDEX "ChainlistRowTaskLink_row_task_id_key" ON "ChainlistRowTaskLink"("row_task_id");

-- CreateIndex
CREATE INDEX "PipelineRepeating_blueprint_id_frequency_idx" ON "PipelineRepeating"("blueprint_id", "frequency");

-- CreateIndex
CREATE INDEX "PipelineRepeating_created_at_idx" ON "PipelineRepeating"("created_at");

-- CreateIndex
CREATE INDEX "PipelineRepeating_starts_at_idx" ON "PipelineRepeating"("starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "PipelineRepeating_project_id_frequency_key" ON "PipelineRepeating"("project_id", "frequency");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceDevice_serial_number_key" ON "AttendanceDevice"("serial_number");

-- CreateIndex
CREATE UNIQUE INDEX "AttendanceDevice_mac_address_key" ON "AttendanceDevice"("mac_address");

-- CreateIndex
CREATE INDEX "Attendance_employee_id_checked_at_idx" ON "Attendance"("employee_id", "checked_at");

-- CreateIndex
CREATE INDEX "EmployeeActivity_employee_id_created_at_idx" ON "EmployeeActivity"("employee_id", "created_at");

-- CreateIndex
CREATE INDEX "EmployeeActivity_executed_at_created_at_idx" ON "EmployeeActivity"("executed_at", "created_at");

-- CreateIndex
CREATE INDEX "PerformanceDiscredit_employee_id_created_at_idx" ON "PerformanceDiscredit"("employee_id", "created_at");

-- AddForeignKey
ALTER TABLE "EmployeeRecord" ADD CONSTRAINT "EmployeeRecord_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeMember" ADD CONSTRAINT "EmployeeMember_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeAddress" ADD CONSTRAINT "EmployeeAddress_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeAccount" ADD CONSTRAINT "EmployeeAccount_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeSetting" ADD CONSTRAINT "EmployeeSetting_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BroadcastMessage" ADD CONSTRAINT "BroadcastMessage_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Broadcast" ADD CONSTRAINT "Broadcast_broadcast_id_fkey" FOREIGN KEY ("broadcast_id") REFERENCES "BroadcastMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Broadcast" ADD CONSTRAINT "Broadcast_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimetableHoliday" ADD CONSTRAINT "TimetableHoliday_holiday_name_id_fkey" FOREIGN KEY ("holiday_name_id") REFERENCES "TimetableHolidayName"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimetableLeave" ADD CONSTRAINT "TimetableLeave_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeePermission" ADD CONSTRAINT "EmployeePermission_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistTask" ADD CONSTRAINT "ChecklistTask_repeating_id_fkey" FOREIGN KEY ("repeating_id") REFERENCES "ChecklistTaskRepeating"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistTask" ADD CONSTRAINT "ChecklistTask_assigner_id_fkey" FOREIGN KEY ("assigner_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistTask" ADD CONSTRAINT "ChecklistTask_doer_id_fkey" FOREIGN KEY ("doer_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChecklistTaskRepeating" ADD CONSTRAINT "ChecklistTaskRepeating_doer_id_fkey" FOREIGN KEY ("doer_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineBlueprintStep" ADD CONSTRAINT "PipelineBlueprintStep_blueprint_id_fkey" FOREIGN KEY ("blueprint_id") REFERENCES "PipelineBlueprint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineBlueprintStep" ADD CONSTRAINT "PipelineBlueprintStep_link_blueprint_id_fkey" FOREIGN KEY ("link_blueprint_id") REFERENCES "PipelineBlueprint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineBlueprintStepSetting" ADD CONSTRAINT "PipelineBlueprintStepSetting_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "PipelineBlueprintStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineBlueprintStepSetting" ADD CONSTRAINT "PipelineBlueprintStepSetting_step_jump_id_fkey" FOREIGN KEY ("step_jump_id") REFERENCES "PipelineBlueprintStep"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineBlueprintStepDoer" ADD CONSTRAINT "PipelineBlueprintStepDoer_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "PipelineBlueprintStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineBlueprintStepDoer" ADD CONSTRAINT "PipelineBlueprintStepDoer_doer_id_fkey" FOREIGN KEY ("doer_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineProject" ADD CONSTRAINT "PipelineProject_blueprint_id_fkey" FOREIGN KEY ("blueprint_id") REFERENCES "PipelineBlueprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineProjectSetting" ADD CONSTRAINT "PipelineProjectSetting_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "PipelineProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineProjectSetting" ADD CONSTRAINT "PipelineProjectSetting_blueprint_id_fkey" FOREIGN KEY ("blueprint_id") REFERENCES "PipelineBlueprint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineProjectDoer" ADD CONSTRAINT "PipelineProjectDoer_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "PipelineProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineProjectDoer" ADD CONSTRAINT "PipelineProjectDoer_doer_id_fkey" FOREIGN KEY ("doer_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRow" ADD CONSTRAINT "ChainlistRow_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "PipelineProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRow" ADD CONSTRAINT "ChainlistRow_blueprint_id_fkey" FOREIGN KEY ("blueprint_id") REFERENCES "PipelineBlueprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRow" ADD CONSTRAINT "ChainlistRow_row_task_id_fkey" FOREIGN KEY ("row_task_id") REFERENCES "ChainlistRowTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRowTask" ADD CONSTRAINT "ChainlistRowTask_row_id_fkey" FOREIGN KEY ("row_id") REFERENCES "ChainlistRow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRowTask" ADD CONSTRAINT "ChainlistRowTask_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "PipelineProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRowTask" ADD CONSTRAINT "ChainlistRowTask_blueprint_id_fkey" FOREIGN KEY ("blueprint_id") REFERENCES "PipelineBlueprint"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRowTask" ADD CONSTRAINT "ChainlistRowTask_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "PipelineBlueprintStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRowTask" ADD CONSTRAINT "ChainlistRowTask_doer_id_fkey" FOREIGN KEY ("doer_id") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChainlistRowTaskLink" ADD CONSTRAINT "ChainlistRowTaskLink_row_task_id_fkey" FOREIGN KEY ("row_task_id") REFERENCES "ChainlistRowTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineRepeating" ADD CONSTRAINT "PipelineRepeating_blueprint_id_fkey" FOREIGN KEY ("blueprint_id") REFERENCES "PipelineBlueprint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PipelineRepeating" ADD CONSTRAINT "PipelineRepeating_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "PipelineProject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "AttendanceDevice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeActivity" ADD CONSTRAINT "EmployeeActivity_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PerformanceDiscredit" ADD CONSTRAINT "PerformanceDiscredit_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

