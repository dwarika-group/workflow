import type { EmployeeAccountType } from '@prisma/client';

export interface AccountEntry {
    account_type: EmployeeAccountType;
    account_name: string | null;
    bank_name: string | null;
    account_no: string | null;
    ifsc_no: string | null;
    branch_name: string | null;
    branch_city: string | null;
}
