import { toZonedUTCDay } from './timezone.util';

export const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
export const MONTH_NAMES = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
];

export const getDateTokens = (dateVal: string | number | Date): string => {
    const d = toZonedUTCDay(dateVal);
    return `${DAY_NAMES[d.getUTCDay()]} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCDate()}`;
};

export interface PaginateResult {
    pageIds: string[];
    safePage: number;
    total_pages: number;
}

export const paginate = (ids: string[], page: number, pageSize = 100): PaginateResult => {
    const total = ids.length;
    const total_pages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.max(1, Math.min(page, total_pages));
    const pageIds = ids.slice((safePage - 1) * pageSize, safePage * pageSize);
    return { pageIds, safePage, total_pages };
};

export const buildYearWhere = (
    year: number | string | null | undefined,
    field = 'created_at',
): Record<string, { gte: Date; lt: Date }> => {
    if (!year) return {};
    return {
        [field]: {
            gte: new Date(`${year}-01-01T00:00:00.000Z`),
            lt: new Date(`${parseInt(String(year)) + 1}-01-01T00:00:00.000Z`),
        },
    };
};

export const searchKeywords = (query: string): string[] =>
    [...new Set(query.trim().toLowerCase().split(/\s+/).filter(Boolean))].sort();

export const matchesSearch = (keywords: readonly string[], ...values: unknown[]): boolean => {
    const fields = values.flat().flatMap((value) => (value == null ? [] : [String(value).toLowerCase()]));
    return keywords.every((keyword) => fields.some((field) => field.includes(keyword)));
};

export const encodeSearchCacheTerm = (term: string): string =>
    `${term.includes(' ') ? 'keywords:' : ''}${encodeURIComponent(term)}`;
