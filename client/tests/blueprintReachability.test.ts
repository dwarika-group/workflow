import { describe, it, expect } from 'vitest';
import {
    buildLinkGraph,
    buildFamilyGraph,
    isReachableInGraph,
    getReachableBlueprints,
} from 'features/chainlists/timeline/utility/blueprintReachability';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';

const bp = (id: string, links: { stepId: string; to: string }[] = []): ChainlistBlueprintData =>
    ({
        id,
        name: id,
        steps: links.map(({ stepId, to }) => ({
            id: stepId,
            type: 'LINK',
            link_blueprint: { id: to, name: to },
        })),
    }) as unknown as ChainlistBlueprintData;

const FAMILY = [bp('a', [{ stepId: 's1', to: 'b' }]), bp('b', [{ stepId: 's2', to: 'c' }]), bp('c'), bp('d')];

describe('buildLinkGraph', () => {
    it('records only LINK steps, directed parent -> child', () => {
        const graph = buildLinkGraph(FAMILY);
        expect(graph.get('a')).toEqual(['b']);
        expect(graph.get('b')).toEqual(['c']);
        expect(graph.has('c')).toBe(false);
    });

    it('ignores non-LINK steps and links with no target', () => {
        const withNoise = [
            { id: 'x', name: 'x', steps: [{ id: 's', type: 'STEP', link_blueprint: null }] },
            { id: 'y', name: 'y', steps: [{ id: 's2', type: 'LINK', link_blueprint: null }] },
        ] as unknown as ChainlistBlueprintData[];
        expect(buildLinkGraph(withNoise).size).toBe(0);
    });
});

describe('isReachableInGraph', () => {
    const linkGraph = buildLinkGraph(FAMILY);

    it('treats a blueprint as reachable from itself', () => {
        expect(isReachableInGraph(linkGraph, 'a', 'a')).toBe(true);
    });

    it('follows links transitively but only downward', () => {
        expect(isReachableInGraph(linkGraph, 'a', 'c')).toBe(true);
        expect(isReachableInGraph(linkGraph, 'c', 'a')).toBe(false);
    });

    it('does not reach a disconnected blueprint', () => {
        expect(isReachableInGraph(linkGraph, 'a', 'd')).toBe(false);
    });

    it('terminates on a cycle', () => {
        const cyclic = buildLinkGraph([bp('a', [{ stepId: 's1', to: 'b' }]), bp('b', [{ stepId: 's2', to: 'a' }])]);
        expect(isReachableInGraph(cyclic, 'a', 'b')).toBe(true);
        expect(isReachableInGraph(cyclic, 'a', 'zzz')).toBe(false);
    });
});

describe('buildFamilyGraph', () => {
    it('is undirected, so a child can reach its parent', () => {
        const family = buildFamilyGraph(FAMILY);
        expect(isReachableInGraph(family, 'c', 'a')).toBe(true);
    });

    it('excludes the named step, severing that edge', () => {
        const family = buildFamilyGraph(FAMILY, 's1');
        expect(isReachableInGraph(family, 'a', 'b')).toBe(false);
        expect(isReachableInGraph(family, 'b', 'c')).toBe(true);
    });
});

describe('getReachableBlueprints', () => {
    it('returns the root plus every descendant, and nothing unrelated', () => {
        expect(getReachableBlueprints(FAMILY, 'a').map((b) => b.id)).toEqual(['a', 'b', 'c']);
        expect(getReachableBlueprints(FAMILY, 'd').map((b) => b.id)).toEqual(['d']);
    });
});
