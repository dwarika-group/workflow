import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';

type LinkGraph = Map<string, string[]>;

export const buildLinkGraph = (blueprints: ChainlistBlueprintData[]): LinkGraph => {
    const graph: LinkGraph = new Map();
    for (const blueprint of blueprints) {
        for (const step of blueprint.steps) {
            if (step.type !== 'LINK' || !step.link_blueprint) continue;
            if (!graph.has(blueprint.id)) graph.set(blueprint.id, []);
            graph.get(blueprint.id)!.push(step.link_blueprint.id);
        }
    }
    return graph;
};

export const buildFamilyGraph = (blueprints: ChainlistBlueprintData[], excludeStepId?: string): LinkGraph => {
    const graph: LinkGraph = new Map();
    const addEdge = (a: string, b: string) => {
        if (!graph.has(a)) graph.set(a, []);
        graph.get(a)!.push(b);
    };
    for (const blueprint of blueprints) {
        for (const step of blueprint.steps) {
            if (step.type !== 'LINK' || !step.link_blueprint || step.id === excludeStepId) continue;
            addEdge(blueprint.id, step.link_blueprint.id);
            addEdge(step.link_blueprint.id, blueprint.id);
        }
    }
    return graph;
};

export const isReachableInGraph = (graph: LinkGraph, fromId: string, toId: string): boolean => {
    if (fromId === toId) return true;

    const visited = new Set([fromId]);
    const queue = [fromId];

    while (queue.length > 0) {
        const current = queue.shift()!;
        for (const next of graph.get(current) ?? []) {
            if (next === toId) return true;
            if (visited.has(next)) continue;
            visited.add(next);
            queue.push(next);
        }
    }

    return false;
};

export const getReachableInGraph = (
    graph: LinkGraph,
    blueprintsById: Map<string, ChainlistBlueprintData>,
    fromId: string,
): ChainlistBlueprintData[] => {
    const visited = new Set([fromId]);
    const order = [fromId];
    const queue = [fromId];

    while (queue.length > 0) {
        const current = queue.shift()!;
        for (const next of graph.get(current) ?? []) {
            if (visited.has(next)) continue;
            visited.add(next);
            order.push(next);
            queue.push(next);
        }
    }

    return order.map((id) => blueprintsById.get(id)).filter((b): b is ChainlistBlueprintData => !!b);
};

export const getReachableBlueprints = (
    blueprints: ChainlistBlueprintData[],
    fromId: string,
): ChainlistBlueprintData[] => {
    const byId = new Map(blueprints.map((b) => [b.id, b]));
    return getReachableInGraph(buildLinkGraph(blueprints), byId, fromId);
};
