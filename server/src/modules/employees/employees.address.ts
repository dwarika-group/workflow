import type { EmployeeAddressType } from '@prisma/client';

export interface AddressEntry {
    type: EmployeeAddressType;
    address: string;
}
