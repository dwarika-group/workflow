import { describe, it, expect } from 'vitest';
import { canSeeProject } from 'features/chainlists/layout/Main/ChainlistsLayout.model';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';

const ME = 'emp-me';
const SOMEONE = 'emp-someone';

const blueprint = (id: string, doerIds: string[], parentIds: string[] = []) =>
    ({
        id,
        parents: parentIds.map((parentId) => ({ id: parentId })),
        steps: [{ id: `${id}-step`, doer_ids: doerIds }],
    }) as unknown as ChainlistBlueprintData;

const blueprints = [
    blueprint('main', [SOMEONE]),
    blueprint('linked', [ME], ['main']),
    blueprint('unrelated', [SOMEONE]),
];

const project = (
    blueprintId: string,
    doer_mode: 'EVERYONE' | 'WHITELIST' | 'BLACKLIST' = 'EVERYONE',
    doer_list: string[] = [],
) => ({ blueprint: { id: blueprintId, name: blueprintId }, doer_mode, doer_list });

describe('who gets a new project in their Chainlists list', () => {
    it('is every write user, doer or not', () => {
        expect(canSeeProject(project('unrelated'), blueprints, ME, true)).toBe(true);
    });

    it('is a read user who is a doer anywhere in its chain, linked blueprints included', () => {
        expect(canSeeProject(project('main'), blueprints, ME, false)).toBe(true);
    });

    it('is not a read user who is a doer nowhere in its chain', () => {
        expect(canSeeProject(project('unrelated'), blueprints, ME, false)).toBe(false);
    });

    it('follows a Whitelist: only the people on it', () => {
        expect(canSeeProject(project('unrelated', 'WHITELIST', [ME]), blueprints, ME, false)).toBe(true);
        expect(canSeeProject(project('main', 'WHITELIST', [SOMEONE]), blueprints, ME, false)).toBe(false);
    });

    it('follows a Blacklist: doers in the chain except the people on it', () => {
        expect(canSeeProject(project('main', 'BLACKLIST', [ME]), blueprints, ME, false)).toBe(false);
        expect(canSeeProject(project('main', 'BLACKLIST', [SOMEONE]), blueprints, ME, false)).toBe(true);
        expect(canSeeProject(project('unrelated', 'BLACKLIST', []), blueprints, ME, false)).toBe(false);
    });

    it('is nobody on a signed-out device', () => {
        expect(canSeeProject(project('main'), blueprints, null, false)).toBe(false);
    });
});
