import { describe, it, expect } from 'vitest';
import { computeEffectiveDoerIds, projectDoerAuthorizedWhere } from 'modules/chainlists/chainlists.model';

const BLUEPRINT_DOERS = ['a', 'b', 'c'];

describe('computeEffectiveDoerIds', () => {
    it('EVERYONE grants access to every blueprint doer regardless of the list', () => {
        expect([...computeEffectiveDoerIds('EVERYONE', [], BLUEPRINT_DOERS)].sort()).toEqual(['a', 'b', 'c']);
        expect([...computeEffectiveDoerIds('EVERYONE', ['a'], BLUEPRINT_DOERS)].sort()).toEqual(['a', 'b', 'c']);
    });

    it('WHITELIST grants access to exactly the list, even outside the blueprint doers', () => {
        expect([...computeEffectiveDoerIds('WHITELIST', ['a'], BLUEPRINT_DOERS)]).toEqual(['a']);
        expect([...computeEffectiveDoerIds('WHITELIST', ['z'], BLUEPRINT_DOERS)]).toEqual(['z']);
        expect([...computeEffectiveDoerIds('WHITELIST', [], BLUEPRINT_DOERS)]).toEqual([]);
    });

    it('BLACKLIST grants access to blueprint doers minus the list', () => {
        expect([...computeEffectiveDoerIds('BLACKLIST', ['b'], BLUEPRINT_DOERS)].sort()).toEqual(['a', 'c']);
        expect([...computeEffectiveDoerIds('BLACKLIST', [], BLUEPRINT_DOERS)].sort()).toEqual(['a', 'b', 'c']);
        expect([...computeEffectiveDoerIds('BLACKLIST', BLUEPRINT_DOERS, BLUEPRINT_DOERS)]).toEqual([]);
    });

    it('BLACKLIST ignores listed ids that are not blueprint doers', () => {
        expect([...computeEffectiveDoerIds('BLACKLIST', ['z'], BLUEPRINT_DOERS)].sort()).toEqual(['a', 'b', 'c']);
    });
});

describe('projectDoerAuthorizedWhere', () => {
    it('authorises EVERYONE unconditionally, and the other modes by list membership', () => {
        expect(projectDoerAuthorizedWhere('emp-1')).toEqual({
            OR: [
                { doer_mode: 'EVERYONE' },
                { doer_mode: 'WHITELIST', doer_list: { some: { doer_id: 'emp-1' } } },
                { doer_mode: 'BLACKLIST', doer_list: { none: { doer_id: 'emp-1' } } },
            ],
        });
    });

    it('has no write-access bypass — scoring is decided purely by doer mode', () => {
        const where = projectDoerAuthorizedWhere('emp-1');
        expect(JSON.stringify(where)).not.toMatch(/write|permission/i);
    });
});
