import type { BloodGroup, EmployeeMemberType, Gender, Nationality, Qualification, Religion } from '@prisma/client';

export interface MemberEntry {
    type: EmployeeMemberType;
    name: string;
    phone_code: string | null;
    phone: string | null;
    email: string | null;
    gender: Gender;
    blood_group: BloodGroup | null;
    qualification: Qualification | null;
    nationality: Nationality | null;
    religion: Religion | null;
    birth_date: Date | null;
    anniversary_date: Date | null;
}
