import { describe, expect, it } from 'vitest';
import { iCreate as createBroadcast } from 'modules/broadcasts/broadcasts.validation';
import { iCreate as createEmployee, iUpdate as updateEmployee } from 'modules/employees/employees.validation';

const profile = {
    name: 'Employee Name',
    phone_code: '+91',
    phone: '1234567890',
    gender: 'OTHER',
    qualification: 'BACHELORS',
    designation: 'Engineer',
    department: 'Engineering',
    blood_group: 'A_POS',
    email: 'employee@example.com',
    start_time: '09:00',
    working_hours: 8,
    break_duration: 30,
};

const employeeDetails = (ifscLength: number, addressLength: number) => ({
    accounts: [
        {
            account_type: 'SALARY',
            account_name: 'Employee Name',
            bank_name: 'Bank',
            account_no: '123456',
            ifsc_no: 'A'.repeat(ifscLength),
            branch_name: 'Head Office',
            branch_city: 'City',
        },
    ],
    addresses: [{ type: 'CURRENT', address: 'A'.repeat(addressLength) }],
});

describe.each([
    ['create', createEmployee.schema, profile],
    ['update', updateEmployee.schema, {}],
] as const)('employee %s text limits', (_name, schema, base) => {
    it('accepts 50 IFSC characters and 300 address characters', () => {
        expect(schema.safeParse({ ...base, ...employeeDetails(50, 300) }).success).toBe(true);
    });

    it('rejects each field above its limit', () => {
        const result = schema.safeParse({ ...base, ...employeeDetails(51, 301) });
        expect(result.error?.issues.map(({ path }) => path)).toEqual([
            ['addresses', 0, 'address'],
            ['accounts', 0, 'ifsc_no'],
        ]);
    });
});

it('accepts exactly 1,000 broadcast characters and rejects 1,001', () => {
    expect(createBroadcast.schema.safeParse({ message: 'A'.repeat(1000) }).success).toBe(true);
    expect(createBroadcast.schema.safeParse({ message: 'A'.repeat(1001) }).success).toBe(false);
});
