import { expect, it } from 'vitest';
import { matchesSearch, searchKeywords } from 'util/search.util';

it('requires every keyword and lets them match different fields in any order', () => {
    const keywords = searchKeywords('  DEPOT  urgent depot  ');
    expect(keywords).toEqual(['depot', 'urgent']);
    expect(matchesSearch(keywords, 'North Depot', ['Routine', 'Urgent delivery'])).toBe(true);
    expect(matchesSearch(keywords, 'North Depot', 'Routine delivery')).toBe(false);
});
