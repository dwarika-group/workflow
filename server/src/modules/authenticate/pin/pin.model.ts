import { prisma } from 'config/database.config';

const PIN_SELECT = {
    id: true,
    phone: true,
    phone_code: true,
    email: true,
    deleted_at: true,
    pin_hash: true,
    locked_at: true,
};

export const findPinEmployee = (id: string) => prisma.employee.findUnique({ where: { id }, select: PIN_SELECT });

export const updatePinEmployee = (
    id: string,
    previousHash: string | null,
    previousUpdatedAt: Date | null,
    pinHash: string | null,
    updatedAt: Date,
) =>
    prisma.employee.updateMany({
        where: { id, deleted_at: null, pin_hash: previousHash, locked_at: previousUpdatedAt },
        data: { pin_hash: pinHash, locked_at: updatedAt },
    });
