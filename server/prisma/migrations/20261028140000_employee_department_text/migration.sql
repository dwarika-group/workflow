-- AlterTable
ALTER TABLE "Employee" ALTER COLUMN "department" SET DATA TYPE VARCHAR(100) USING (
    CASE "department"::TEXT
        WHEN 'ADMINISTRATION' THEN 'Administration'
        WHEN 'CUSTOMER_SUPPORT' THEN 'Customer Support'
        WHEN 'DESIGN' THEN 'Design'
        WHEN 'ENGINEERING' THEN 'Engineering'
        WHEN 'FINANCE' THEN 'Finance'
        WHEN 'HUMAN_RESOURCES' THEN 'Human Resources'
        WHEN 'INFORMATION_TECHNOLOGY' THEN 'Information Technology'
        WHEN 'LEGAL' THEN 'Legal'
        WHEN 'MANAGEMENT' THEN 'Management'
        WHEN 'MARKETING' THEN 'Marketing'
        WHEN 'OPERATIONS' THEN 'Operations'
        WHEN 'PURCHASE' THEN 'Purchase'
        WHEN 'SALES' THEN 'Sales'
        ELSE 'Other'
    END
);

-- DropEnum
DROP TYPE "Department";
