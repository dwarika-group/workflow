import { expect, it } from 'vitest';
import { matchesSearchFields, searchKeywords, exactSearchField } from 'util/searchMatch';

it('matches any word or quoted phrase against the searchable fields', () => {
    const keywords = searchKeywords('  DEPOT  urgent depot  ');
    expect(keywords).toEqual(['depot', 'urgent']);
    expect(matchesSearchFields(keywords, ['North Depot', 'Routine delivery'])).toBe(true);
    expect(matchesSearchFields(keywords, ['Elsewhere', 'Urgent delivery'])).toBe(true);
    expect(matchesSearchFields(keywords, ['Elsewhere', 'Routine delivery'])).toBe(false);
    expect(matchesSearchFields(searchKeywords('"north depot"'), ['north', 'depot'])).toBe(false);
    expect(matchesSearchFields(searchKeywords('"" "north depot'), ['North Depot'])).toBe(true);
    expect(matchesSearchFields(searchKeywords('""'), ['North Depot'])).toBe(false);
    expect(matchesSearchFields(searchKeywords('17'), [exactSearchField('171')])).toBe(false);
});
