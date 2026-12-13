import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { checklistSearchKeywords, exactSearchField } from 'util/checklistSearch';
import { searchProjectedRecords } from 'util/searchProjection';
import { prisma } from 'config/database.config';

it('uses one projection per revision and matches phrases, exact fields and literal wildcards', async () => {
    const scope = randomUUID();
    const record = { id: 'one' };
    const build = vi.fn(async () => [
        { record, fields: ['North Depot', '50%_complete', exactSearchField('17')] },
        { record: { id: 'two' }, fields: ['north', 'depot', '50x-complete', exactSearchField('171')] },
    ]);
    const search = (query: string, revision = 'first') =>
        searchProjectedRecords(scope, [revision], checklistSearchKeywords(query), build);
    try {
        expect(await search('"north depot" 17')).toEqual([record]);
        expect(await search('50%_')).toEqual([record]);
        expect(await search('7')).toEqual([]);
        expect((await search('north depot')).map(({ id }) => id).sort()).toEqual(['one', 'two']);
        expect(build).toHaveBeenCalledTimes(1);
        expect(await search('"north depot"', 'second')).toEqual([record]);
        expect(build).toHaveBeenCalledTimes(2);
    } finally {
        await prisma.$executeRaw`
            DELETE FROM "SearchProjection" WHERE id IN (
                ${JSON.stringify([scope, 'first'])}, ${JSON.stringify([scope, 'second'])}
            )
        `;
    }
});
