import path from 'path';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../.env') });

import { PrismaClient, Prisma, type Nationality } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { MODULES, EMPLOYEE_SETTING_TYPE } from '../src/util/types.util';
import { SYSTEM_DEVICE_ID } from '../src/modules/attendance/devices/devices.constants';
import { storageAmountOptions } from '../src/util/storageLimits';

const { DB_URL } = require('./prisma.config') as { DB_URL: string };
const { TIMEZONE, CLOUD_STORAGE_MAX } =
    require('../src/config/env.config') as typeof import('../src/config/env.config');

const prisma = new PrismaClient({ adapter: new PrismaPg(new Pool({ connectionString: DB_URL })) });

const STORAGE_AMOUNT = storageAmountOptions(CLOUD_STORAGE_MAX)[storageAmountOptions(CLOUD_STORAGE_MAX).length - 1]!;

type EmployeeSeed = Prisma.EmployeeUncheckedCreateInput & {
    is_owner?: boolean;
    nationality: Nationality;
};

const EMPLOYEES: EmployeeSeed[] = [
    {
        name: 'Arghadip Das',
        nationality: 'INDIAN',
        phone_code: '+91',
        phone: '7029015143',
        email: 'arghadipdas@icloud.com',
        gender: 'MALE',
        qualification: 'MASTERS',
        designation: 'Software Engineer',
        department: 'Information Technology',
        blood_group: 'O_POS',
        marital_status: 'SINGLE',
        religion: 'HINDU',
        birth_date: new Date('1998-08-06'),
        start_time: '10:00',
        working_hours: 9,
        break_duration: 60,
        is_owner: true,
    },
    {
        name: 'Rahul Dasgupta',
        nationality: 'INDIAN',
        phone_code: '+91',
        phone: '9749883832',
        email: 'rider.rahul7@gmail.com',
        gender: 'MALE',
        qualification: 'BACHELORS',
        designation: 'Support Engineer',
        department: 'Information Technology',
        blood_group: 'O_POS',
        start_time: '10:00',
        working_hours: 9,
        break_duration: 60,
    },
];

async function seedPermissions(userId: string): Promise<void> {
    const permissionData = MODULES.map((module) => ({
        employee_id: userId,
        name: module,
        status: 'WRITE' as const,
        amount: module === 'STORAGE' ? STORAGE_AMOUNT : null,
    }));
    await prisma.employeePermission.createMany({
        data: permissionData,
        skipDuplicates: true,
    });
    const storage = await prisma.employeePermission.findUnique({
        where: { employee_id_name: { employee_id: userId, name: 'STORAGE' } },
        select: { amount: true },
    });
    await prisma.employee.update({ where: { id: userId }, data: { storage: storage!.amount } });
}

interface WeekSeed {
    day: number;
    status: 'OPEN' | 'CLOSED';
}

const WEEKS: WeekSeed[] = [
    { day: 0, status: 'CLOSED' },
    { day: 1, status: 'OPEN' },
    { day: 2, status: 'OPEN' },
    { day: 3, status: 'OPEN' },
    { day: 4, status: 'OPEN' },
    { day: 5, status: 'OPEN' },
    { day: 6, status: 'CLOSED' },
];

interface HolidaySeed {
    date: string;
    names: string[];
}

const HOLIDAYS: HolidaySeed[] = [
    { date: '2026-01-13', names: ['Lohri'] },
    { date: '2026-01-14', names: ['Makar Sankranti'] },
    { date: '2026-02-15', names: ['Maha Shivaratri'] },
    { date: '2026-03-04', names: ['Holi'] },
    { date: '2026-03-20', names: ['Eid-ul-Fitr'] },
    { date: '2026-03-26', names: ['Ram Navami'] },
    { date: '2026-03-31', names: ['Mahavir Jayanti'] },
    { date: '2026-04-03', names: ['Good Friday'] },
    { date: '2026-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2026-05-01', names: ['Buddha Purnima'] },
    { date: '2026-05-28', names: ['Eid-ul-Adha'] },
    { date: '2026-06-26', names: ['Muharram'] },
    { date: '2026-08-27', names: ['Milad-un-Nabi'] },
    { date: '2026-09-04', names: ['Janmashtami'] },
    { date: '2026-10-20', names: ['Dussehra'] },
    { date: '2026-11-08', names: ['Diwali'] },
    { date: '2026-11-24', names: ['Guru Nanak Jayanti'] },
    { date: '2027-01-14', names: ['Lohri'] },
    { date: '2027-01-15', names: ['Makar Sankranti'] },
    { date: '2027-03-06', names: ['Maha Shivaratri'] },
    { date: '2027-03-10', names: ['Eid-ul-Fitr'] },
    { date: '2027-03-22', names: ['Holi'] },
    { date: '2027-03-26', names: ['Good Friday'] },
    { date: '2027-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2027-04-15', names: ['Ram Navami'] },
    { date: '2027-04-19', names: ['Mahavir Jayanti'] },
    { date: '2027-05-17', names: ['Eid-ul-Adha'] },
    { date: '2027-05-20', names: ['Buddha Purnima'] },
    { date: '2027-06-15', names: ['Muharram'] },
    { date: '2027-08-16', names: ['Milad-un-Nabi'] },
    { date: '2027-08-25', names: ['Janmashtami'] },
    { date: '2027-10-09', names: ['Dussehra'] },
    { date: '2027-10-29', names: ['Diwali'] },
    { date: '2027-11-14', names: ['Guru Nanak Jayanti'] },
    { date: '2028-01-14', names: ['Lohri'] },
    { date: '2028-01-15', names: ['Makar Sankranti'] },
    { date: '2028-02-23', names: ['Maha Shivaratri'] },
    { date: '2028-02-27', names: ['Eid-ul-Fitr'] },
    { date: '2028-03-11', names: ['Holi'] },
    { date: '2028-04-03', names: ['Ram Navami'] },
    { date: '2028-04-07', names: ['Mahavir Jayanti'] },
    { date: '2028-04-13', names: ['Baisakhi'] },
    { date: '2028-04-14', names: ['Good Friday', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2028-05-05', names: ['Eid-ul-Adha'] },
    { date: '2028-05-08', names: ['Buddha Purnima'] },
    { date: '2028-06-03', names: ['Muharram'] },
    { date: '2028-08-04', names: ['Milad-un-Nabi'] },
    { date: '2028-08-13', names: ['Janmashtami'] },
    { date: '2028-09-27', names: ['Dussehra'] },
    { date: '2028-10-17', names: ['Diwali'] },
    { date: '2028-11-02', names: ['Guru Nanak Jayanti'] },
    { date: '2029-01-13', names: ['Lohri'] },
    { date: '2029-01-14', names: ['Makar Sankranti'] },
    { date: '2029-02-11', names: ['Maha Shivaratri'] },
    { date: '2029-02-15', names: ['Eid-ul-Fitr'] },
    { date: '2029-03-01', names: ['Holi'] },
    { date: '2029-03-30', names: ['Good Friday'] },
    { date: '2029-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2029-04-23', names: ['Ram Navami'] },
    { date: '2029-04-24', names: ['Eid-ul-Adha'] },
    { date: '2029-04-26', names: ['Mahavir Jayanti'] },
    { date: '2029-05-24', names: ['Muharram'] },
    { date: '2029-05-27', names: ['Buddha Purnima'] },
    { date: '2029-07-25', names: ['Milad-un-Nabi'] },
    { date: '2029-09-01', names: ['Janmashtami'] },
    { date: '2029-10-16', names: ['Dussehra'] },
    { date: '2029-11-05', names: ['Diwali'] },
    { date: '2029-11-21', names: ['Guru Nanak Jayanti'] },
    { date: '2030-01-13', names: ['Lohri'] },
    { date: '2030-01-14', names: ['Makar Sankranti'] },
    { date: '2030-02-05', names: ['Eid-ul-Fitr'] },
    { date: '2030-03-02', names: ['Maha Shivaratri'] },
    { date: '2030-03-20', names: ['Holi'] },
    { date: '2030-04-12', names: ['Ram Navami'] },
    { date: '2030-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti', 'Eid-ul-Adha'] },
    { date: '2030-04-16', names: ['Mahavir Jayanti'] },
    { date: '2030-04-19', names: ['Good Friday'] },
    { date: '2030-05-13', names: ['Muharram'] },
    { date: '2030-05-17', names: ['Buddha Purnima'] },
    { date: '2030-07-14', names: ['Milad-un-Nabi'] },
    { date: '2030-08-21', names: ['Janmashtami'] },
    { date: '2030-10-06', names: ['Dussehra'] },
    { date: '2030-10-26', names: ['Diwali'] },
    { date: '2030-11-10', names: ['Guru Nanak Jayanti'] },
    { date: '2031-01-14', names: ['Lohri'] },
    { date: '2031-01-15', names: ['Makar Sankranti'] },
    { date: '2031-01-25', names: ['Eid-ul-Fitr'] },
    { date: '2031-02-20', names: ['Maha Shivaratri'] },
    { date: '2031-03-09', names: ['Holi'] },
    { date: '2031-04-01', names: ['Ram Navami'] },
    { date: '2031-04-03', names: ['Eid-ul-Adha'] },
    { date: '2031-04-05', names: ['Mahavir Jayanti'] },
    { date: '2031-04-11', names: ['Good Friday'] },
    { date: '2031-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2031-05-02', names: ['Muharram'] },
    { date: '2031-05-07', names: ['Buddha Purnima'] },
    { date: '2031-07-03', names: ['Milad-un-Nabi'] },
    { date: '2031-08-09', names: ['Janmashtami'] },
    { date: '2031-10-25', names: ['Dussehra'] },
    { date: '2031-11-14', names: ['Diwali'] },
    { date: '2031-11-28', names: ['Guru Nanak Jayanti'] },
    { date: '2032-01-14', names: ['Lohri', 'Eid-ul-Fitr'] },
    { date: '2032-01-15', names: ['Makar Sankranti'] },
    { date: '2032-03-10', names: ['Maha Shivaratri'] },
    { date: '2032-03-22', names: ['Eid-ul-Adha'] },
    { date: '2032-03-26', names: ['Good Friday'] },
    { date: '2032-03-27', names: ['Holi'] },
    { date: '2032-04-13', names: ['Baisakhi'] },
    { date: '2032-04-14', names: ['Dr. B.R. Ambedkar Jayanti'] },
    { date: '2032-04-19', names: ['Ram Navami'] },
    { date: '2032-04-21', names: ['Muharram'] },
    { date: '2032-04-23', names: ['Mahavir Jayanti'] },
    { date: '2032-05-25', names: ['Buddha Purnima'] },
    { date: '2032-06-22', names: ['Milad-un-Nabi'] },
    { date: '2032-08-28', names: ['Janmashtami'] },
    { date: '2032-10-14', names: ['Dussehra'] },
    { date: '2032-11-02', names: ['Diwali'] },
    { date: '2032-11-17', names: ['Guru Nanak Jayanti'] },
    { date: '2033-01-03', names: ['Eid-ul-Fitr'] },
    { date: '2033-01-13', names: ['Lohri'] },
    { date: '2033-01-14', names: ['Makar Sankranti'] },
    { date: '2033-02-27', names: ['Maha Shivaratri'] },
    { date: '2033-03-12', names: ['Eid-ul-Adha'] },
    { date: '2033-03-16', names: ['Holi'] },
    { date: '2033-04-07', names: ['Ram Navami'] },
    { date: '2033-04-10', names: ['Muharram'] },
    { date: '2033-04-12', names: ['Mahavir Jayanti'] },
    { date: '2033-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2033-04-15', names: ['Good Friday'] },
    { date: '2033-05-14', names: ['Buddha Purnima'] },
    { date: '2033-06-11', names: ['Milad-un-Nabi'] },
    { date: '2033-08-17', names: ['Janmashtami'] },
    { date: '2033-10-03', names: ['Dussehra'] },
    { date: '2033-10-22', names: ['Diwali'] },
    { date: '2033-11-06', names: ['Guru Nanak Jayanti'] },
    { date: '2033-12-23', names: ['Eid-ul-Fitr'] },
    { date: '2034-01-13', names: ['Lohri'] },
    { date: '2034-01-14', names: ['Makar Sankranti'] },
    { date: '2034-02-17', names: ['Maha Shivaratri'] },
    { date: '2034-03-01', names: ['Eid-ul-Adha'] },
    { date: '2034-03-05', names: ['Holi'] },
    { date: '2034-03-28', names: ['Ram Navami'] },
    { date: '2034-03-30', names: ['Muharram'] },
    { date: '2034-04-01', names: ['Mahavir Jayanti'] },
    { date: '2034-04-07', names: ['Good Friday'] },
    { date: '2034-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2034-05-03', names: ['Buddha Purnima'] },
    { date: '2034-05-31', names: ['Milad-un-Nabi'] },
    { date: '2034-09-05', names: ['Janmashtami'] },
    { date: '2034-10-22', names: ['Dussehra'] },
    { date: '2034-11-10', names: ['Diwali'] },
    { date: '2034-11-25', names: ['Guru Nanak Jayanti'] },
    { date: '2034-12-12', names: ['Eid-ul-Fitr'] },
    { date: '2035-01-14', names: ['Lohri'] },
    { date: '2035-01-15', names: ['Makar Sankranti'] },
    { date: '2035-02-18', names: ['Eid-ul-Adha'] },
    { date: '2035-03-08', names: ['Maha Shivaratri'] },
    { date: '2035-03-20', names: ['Muharram'] },
    { date: '2035-03-23', names: ['Good Friday'] },
    { date: '2035-03-24', names: ['Holi'] },
    { date: '2035-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2035-04-16', names: ['Ram Navami'] },
    { date: '2035-04-20', names: ['Mahavir Jayanti'] },
    { date: '2035-05-21', names: ['Milad-un-Nabi'] },
    { date: '2035-05-22', names: ['Buddha Purnima'] },
    { date: '2035-08-26', names: ['Janmashtami'] },
    { date: '2035-10-11', names: ['Dussehra'] },
    { date: '2035-10-30', names: ['Diwali'] },
    { date: '2035-11-15', names: ['Guru Nanak Jayanti'] },
    { date: '2035-12-02', names: ['Eid-ul-Fitr'] },
    { date: '2036-01-14', names: ['Lohri'] },
    { date: '2036-01-15', names: ['Makar Sankranti'] },
    { date: '2036-02-08', names: ['Eid-ul-Adha'] },
    { date: '2036-02-25', names: ['Maha Shivaratri'] },
    { date: '2036-03-08', names: ['Muharram'] },
    { date: '2036-03-12', names: ['Holi'] },
    { date: '2036-04-05', names: ['Ram Navami'] },
    { date: '2036-04-08', names: ['Mahavir Jayanti'] },
    { date: '2036-04-11', names: ['Good Friday'] },
    { date: '2036-04-13', names: ['Baisakhi'] },
    { date: '2036-04-14', names: ['Dr. B.R. Ambedkar Jayanti'] },
    { date: '2036-05-09', names: ['Milad-un-Nabi'] },
    { date: '2036-05-10', names: ['Buddha Purnima'] },
    { date: '2036-08-14', names: ['Janmashtami'] },
    { date: '2036-09-29', names: ['Dussehra'] },
    { date: '2036-10-18', names: ['Diwali'] },
    { date: '2036-11-03', names: ['Guru Nanak Jayanti'] },
    { date: '2036-11-20', names: ['Eid-ul-Fitr'] },
    { date: '2037-01-13', names: ['Lohri'] },
    { date: '2037-01-14', names: ['Makar Sankranti'] },
    { date: '2037-01-27', names: ['Eid-ul-Adha'] },
    { date: '2037-02-13', names: ['Maha Shivaratri'] },
    { date: '2037-02-26', names: ['Muharram'] },
    { date: '2037-03-02', names: ['Holi'] },
    { date: '2037-03-25', names: ['Ram Navami'] },
    { date: '2037-03-29', names: ['Mahavir Jayanti'] },
    { date: '2037-04-03', names: ['Good Friday'] },
    { date: '2037-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2037-04-29', names: ['Buddha Purnima', 'Milad-un-Nabi'] },
    { date: '2037-09-02', names: ['Janmashtami'] },
    { date: '2037-10-18', names: ['Dussehra'] },
    { date: '2037-11-07', names: ['Diwali'] },
    { date: '2037-11-10', names: ['Eid-ul-Fitr'] },
    { date: '2037-11-22', names: ['Guru Nanak Jayanti'] },
    { date: '2038-01-13', names: ['Lohri'] },
    { date: '2038-01-14', names: ['Makar Sankranti'] },
    { date: '2038-01-17', names: ['Eid-ul-Adha'] },
    { date: '2038-02-15', names: ['Muharram'] },
    { date: '2038-03-04', names: ['Maha Shivaratri'] },
    { date: '2038-03-21', names: ['Holi'] },
    { date: '2038-04-13', names: ['Ram Navami'] },
    { date: '2038-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2038-04-17', names: ['Mahavir Jayanti'] },
    { date: '2038-04-18', names: ['Milad-un-Nabi'] },
    { date: '2038-04-23', names: ['Good Friday'] },
    { date: '2038-05-18', names: ['Buddha Purnima'] },
    { date: '2038-08-23', names: ['Janmashtami'] },
    { date: '2038-10-07', names: ['Dussehra'] },
    { date: '2038-10-27', names: ['Diwali'] },
    { date: '2038-10-30', names: ['Eid-ul-Fitr'] },
    { date: '2038-11-11', names: ['Guru Nanak Jayanti'] },
    { date: '2039-01-06', names: ['Eid-ul-Adha'] },
    { date: '2039-01-14', names: ['Lohri'] },
    { date: '2039-01-15', names: ['Makar Sankranti'] },
    { date: '2039-02-04', names: ['Muharram'] },
    { date: '2039-02-21', names: ['Maha Shivaratri'] },
    { date: '2039-03-11', names: ['Holi'] },
    { date: '2039-04-03', names: ['Ram Navami'] },
    { date: '2039-04-07', names: ['Milad-un-Nabi', 'Mahavir Jayanti'] },
    { date: '2039-04-08', names: ['Good Friday'] },
    { date: '2039-04-14', names: ['Baisakhi', 'Dr. B.R. Ambedkar Jayanti'] },
    { date: '2039-05-08', names: ['Buddha Purnima'] },
    { date: '2039-08-11', names: ['Janmashtami'] },
    { date: '2039-10-19', names: ['Eid-ul-Fitr'] },
    { date: '2039-10-26', names: ['Dussehra'] },
    { date: '2039-11-15', names: ['Diwali'] },
    { date: '2039-11-30', names: ['Guru Nanak Jayanti'] },
    { date: '2039-12-26', names: ['Eid-ul-Adha'] },
    { date: '2040-01-14', names: ['Lohri'] },
    { date: '2040-01-15', names: ['Makar Sankranti'] },
    { date: '2040-01-25', names: ['Muharram'] },
    { date: '2040-03-11', names: ['Maha Shivaratri'] },
    { date: '2040-03-27', names: ['Milad-un-Nabi'] },
    { date: '2040-03-29', names: ['Holi'] },
    { date: '2040-03-30', names: ['Good Friday'] },
    { date: '2040-04-13', names: ['Baisakhi'] },
    { date: '2040-04-14', names: ['Dr. B.R. Ambedkar Jayanti'] },
    { date: '2040-04-20', names: ['Ram Navami'] },
    { date: '2040-04-25', names: ['Mahavir Jayanti'] },
    { date: '2040-05-26', names: ['Buddha Purnima'] },
    { date: '2040-08-29', names: ['Janmashtami'] },
    { date: '2040-10-08', names: ['Eid-ul-Fitr'] },
    { date: '2040-10-15', names: ['Dussehra'] },
    { date: '2040-11-04', names: ['Diwali'] },
    { date: '2040-11-18', names: ['Guru Nanak Jayanti'] },
    { date: '2040-12-15', names: ['Eid-ul-Adha'] },
];

interface RecurringHoliday {
    name: string;
    month: number;
    day: number;
}

const RECURRING_HOLIDAYS: RecurringHoliday[] = [
    { name: "New Year's Day", month: 1, day: 1 },
    { name: 'Republic Day', month: 1, day: 26 },
    { name: 'Independence Day', month: 8, day: 15 },
    { name: 'Gandhi Jayanti', month: 10, day: 2 },
    { name: 'Christmas Day', month: 12, day: 25 },
];

for (let year = 2026; year <= 2100; year++) {
    for (const { name, month, day } of RECURRING_HOLIDAYS) {
        const mm = String(month).padStart(2, '0');
        const dd = String(day).padStart(2, '0');
        HOLIDAYS.push({ date: `${year}-${mm}-${dd}`, names: [name] });
    }
}

async function seedWeeks(): Promise<void> {
    for (const w of WEEKS) {
        await prisma.timetableWeek.upsert({
            where: { day: w.day },
            update: { status: w.status },
            create: w,
        });
    }
    console.log('[Seed] Weeks upserted');
}

async function seedHolidays(): Promise<void> {
    const holidayIdByName = new Map<string, string>();
    let dateCount = 0;

    for (const { date, names } of HOLIDAYS) {
        for (const name of names) {
            let holidayId = holidayIdByName.get(name);
            if (!holidayId) {
                const holiday = await prisma.timetableHolidayName.upsert({
                    where: { name },
                    update: {},
                    create: { name },
                });
                holidayId = holiday.id;
                holidayIdByName.set(name, holidayId);
            }
            await prisma.timetableHoliday.upsert({
                where: { name_id_date: { name_id: holidayId, date: new Date(date) } },
                update: { status: 'CLOSED' },
                create: { name_id: holidayId, date: new Date(date), status: 'CLOSED' },
            });
            dateCount++;
        }
    }
    console.log(`[Seed] Holidays upserted: ${holidayIdByName.size} names, ${dateCount} dates`);
}

async function seedSystemDevice(timezone: string): Promise<void> {
    const device = await prisma.attendanceDevice.upsert({
        where: { id: SYSTEM_DEVICE_ID },
        update: {},
        create: { id: SYSTEM_DEVICE_ID, name: 'System', timezone, status: 'ENABLED' },
    });
    console.log(`[Seed] System device upserted: ${device.id}`);
}

async function main(): Promise<void> {
    for (const { is_owner, nationality: _nationality, ...employeeData } of EMPLOYEES) {
        const employee = await prisma.employee.upsert({
            where: { phone: employeeData.phone },
            update: employeeData,
            create: employeeData,
        });
        console.log(`[Seed] Employee upserted: ${employee.name} (${employee.phone})`);
        await prisma.employeeSetting.upsert({
            where: { employee_id_name: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.IS_OWNER } },
            update: { status: !!is_owner },
            create: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.IS_OWNER, status: !!is_owner },
        });
        await prisma.employeeSetting.upsert({
            where: { employee_id_name: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH } },
            update: {},
            create: { employee_id: employee.id, name: EMPLOYEE_SETTING_TYPE.BIRTHDAY_WISH, status: true },
        });
        await seedPermissions(employee.id);
    }
    console.log(`[Seed] Permissions upserted for modules: ${MODULES.join(', ')}`);

    await seedWeeks();
    await seedHolidays();
    await seedSystemDevice(TIMEZONE);
}

export { prisma };

if (require.main === module) {
    main()
        .catch((e) => {
            console.error('[Seed] Error:', e);
            process.exit(1);
        })
        .finally(() => prisma.$disconnect());
}
