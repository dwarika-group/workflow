import { afterEach, describe, expect, it } from 'vitest';
import { prisma } from 'config/database.config';
import { redis } from 'config/cache.config';
import { redisRecord } from 'config/redisRecord.config';
import {
    createDiscredits,
    listDiscredits,
    modifyDiscredit,
    withdrawDiscredit,
} from 'modules/performance/discredits/discredits.service';
import { DISCREDIT_ITEM_KEY, DISCREDITS_LIST_KEY } from 'modules/performance/discredits/discredits.constants';
import { pickEmployees } from '../fixtures';

const NOTE = `discredit cache test ${Date.now()}`;

afterEach(async () => {
    await prisma.performanceDiscredit.deleteMany({ where: { note: { startsWith: NOTE } } });
});

describe('discredit cache', () => {
    it('lists ids, caches each discredit, and refreshes only the edited item', async () => {
        const [deductor, deductee] = await pickEmployees(2);
        const [created] = await createDiscredits([{ deductee_id: deductee!.id, note: NOTE, points: -3 }], deductor!.id);
        await redis.del(DISCREDITS_LIST_KEY(deductee!.id, 'NEWEST'));

        const { discredits } = await listDiscredits(deductee!.id, 1, 'NEWEST');
        expect(discredits.map(({ id }) => id)).toContain(created!.id);
        expect(JSON.parse((await redisRecord.get(DISCREDITS_LIST_KEY(deductee!.id, 'NEWEST')))!)).toContain(
            created!.id,
        );

        await modifyDiscredit(created!.id, { note: `${NOTE} edited`, points: -4 });
        expect(await redis.exists(DISCREDITS_LIST_KEY(deductee!.id, 'NEWEST'))).toBe(1);
        expect(JSON.parse((await redisRecord.get(DISCREDIT_ITEM_KEY(created!.id)))!)).toMatchObject({
            note: `${NOTE} edited`,
            points: -4,
        });
        expect((await listDiscredits(deductee!.id, 1, 'NEWEST')).discredits).toContainEqual(
            expect.objectContaining({ id: created!.id, note: `${NOTE} edited` }),
        );
    });

    it('withdraws once, then reports the discredit as already gone', async () => {
        const [deductor, deductee] = await pickEmployees(2);
        const [created] = await createDiscredits([{ deductee_id: deductee!.id, note: NOTE, points: -2 }], deductor!.id);
        await listDiscredits(deductee!.id, 1, 'NEWEST');

        expect(await withdrawDiscredit(created!.id)).toEqual({ deductee_id: deductee!.id });
        expect(await redis.exists(DISCREDIT_ITEM_KEY(created!.id))).toBe(0);
        expect(await redis.exists(DISCREDITS_LIST_KEY(deductee!.id, 'NEWEST'))).toBe(0);
        expect((await listDiscredits(deductee!.id, 1, 'NEWEST')).discredits.map(({ id }) => id)).not.toContain(
            created!.id,
        );
        expect(await withdrawDiscredit(created!.id)).toBeNull();
        await expect(modifyDiscredit(created!.id, { note: `${NOTE} late edit`, points: -1 })).rejects.toMatchObject({
            code: 409,
        });
    });
});
