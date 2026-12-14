import { Prisma } from '@prisma/client';

export const anySearchTermSql = (
    terms: readonly string[],
    matchesTerm: (term: string, pattern: string) => Prisma.Sql,
): Prisma.Sql => {
    if (!terms.length) return Prisma.sql`FALSE`;
    const matches = terms.map((term) => matchesTerm(term, '%' + term.replace(/[\\%_]/g, '\\$&') + '%'));
    return Prisma.sql`(${Prisma.join(matches, ' OR ')})`;
};
