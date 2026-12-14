import { randomUUID } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { searchKeywords, exactSearchField, matchesSearchFields } from 'util/searchMatch';
import { searchProjectedRecords } from 'util/searchProjection';
import { prisma } from 'config/database.config';

it('uses one projection per revision and matches phrases, exact fields and literal wildcards', async () => {
    const scope = randomUUID();
    const record = { id: 'one' };
    const records = [
        { record, fields: ['North Depot', '50%_complete', exactSearchField('17')] },
        { record: { id: 'two' }, fields: ['north', 'depot', '50x-complete', exactSearchField('171')] },
    ];
    const build = vi.fn(async () => records);
    const search = (query: string, revision = 'first') =>
        searchProjectedRecords(scope, [revision], searchKeywords(query), build);
    try {
        expect(await search('"north depot" 17')).toEqual([record]);
        expect(await search('50%_')).toEqual([record]);
        expect(await search('7')).toEqual([]);
        expect((await search('north depot')).map(({ id }) => id).sort()).toEqual(['one', 'two']);
        for (const query of ['"north depot" 171', '"" "north depot', '50%_', '7', '""', 'missing depot']) {
            const expected = records
                .filter(({ fields }) => matchesSearchFields(searchKeywords(query), fields))
                .map(({ record }) => record.id)
                .sort();
            expect((await search(query)).map(({ id }) => id).sort()).toEqual(expected);
        }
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
