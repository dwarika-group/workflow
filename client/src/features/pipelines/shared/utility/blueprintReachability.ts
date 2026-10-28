export interface ReachabilityStep {
    id: string;
    type: 'STEP' | 'LINK';
    link_blueprint: { id: string } | null;
}

export interface ReachabilityBlueprint {
    id: string;
    steps: ReachabilityStep[];
}

type LinkGraph = Map<string, string[]>;

export const buildLinkGraph = (blueprints: ReachabilityBlueprint[]): LinkGraph => {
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

interface LinkEdge {
    from: string;
    to: string;
}

const collectLinkEdges = (blueprints: ReachabilityBlueprint[], excludeStepId?: string): LinkEdge[] => {
    const edges: LinkEdge[] = [];
    for (const blueprint of blueprints) {
        for (const step of blueprint.steps) {
            if (step.type !== 'LINK' || !step.link_blueprint || step.id === excludeStepId) continue;
            edges.push({ from: blueprint.id, to: step.link_blueprint.id });
        }
    }
    return edges;
};

const buildGraphFromEdges = (edges: LinkEdge[], undirected: boolean): LinkGraph => {
    const graph: LinkGraph = new Map();
    const addEdge = (a: string, b: string) => {
        if (!graph.has(a)) graph.set(a, []);
        graph.get(a)!.push(b);
    };
    for (const { from, to } of edges) {
        addEdge(from, to);
        if (undirected) addEdge(to, from);
    }
    return graph;
};

const connectedComponent = (graph: LinkGraph, fromId: string): Set<string> => {
    const visited = new Set([fromId]);
    const queue = [fromId];
    while (queue.length > 0) {
        const current = queue.shift()!;
        for (const next of graph.get(current) ?? []) {
            if (visited.has(next)) continue;
            visited.add(next);
            queue.push(next);
        }
    }
    return visited;
};

const layerDepths = (directedGraph: LinkGraph, roots: string[]): Map<string, number> => {
    const depth = new Map<string, number>();
    const queue: string[] = [];
    for (const root of roots) {
        if (depth.has(root)) continue;
        depth.set(root, 0);
        queue.push(root);
    }
    while (queue.length > 0) {
        const current = queue.shift()!;
        const currentDepth = depth.get(current)!;
        for (const next of directedGraph.get(current) ?? []) {
            if (depth.has(next)) continue;
            depth.set(next, currentDepth + 1);
            queue.push(next);
        }
    }
    return depth;
};

const isReachableInGraph = (graph: LinkGraph, fromId: string, toId: string): boolean => {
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

export const getReachableInGraph = <T extends ReachabilityBlueprint>(
    graph: LinkGraph,
    blueprintsById: Map<string, T>,
    fromId: string,
): T[] => {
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

    return order.map((id) => blueprintsById.get(id)).filter((b): b is T => !!b);
};

export const getReachableBlueprints = <T extends ReachabilityBlueprint>(blueprints: T[], fromId: string): T[] => {
    const byId = new Map(blueprints.map((b) => [b.id, b]));
    return getReachableInGraph(buildLinkGraph(blueprints), byId, fromId);
};

export const canLinkToBlueprint = (
    blueprints: ReachabilityBlueprint[],
    sourceId: string,
    targetId: string,
    excludeStepId?: string,
): boolean => {
    if (sourceId === targetId) return false;

    const edges = collectLinkEdges(blueprints, excludeStepId);
    const sourceOutgoing = edges.filter((e) => e.from === sourceId).map((e) => e.to);
    if (sourceOutgoing.includes(targetId)) return false;

    const fullUndirected = buildGraphFromEdges(edges, true);
    if (sourceOutgoing.length === 0) return !isReachableInGraph(fullUndirected, sourceId, targetId);

    const edgesWithoutSource = edges.filter((e) => e.from !== sourceId);
    const undirectedWithoutSource = buildGraphFromEdges(edgesWithoutSource, true);
    const familyOfTarget = connectedComponent(undirectedWithoutSource, targetId);
    const priorTargetsInSameFamily = sourceOutgoing.filter((t) => familyOfTarget.has(t));

    if (priorTargetsInSameFamily.length === 0) return !isReachableInGraph(fullUndirected, sourceId, targetId);

    const directedWithoutSource = buildGraphFromEdges(edgesWithoutSource, false);
    const roots = [...familyOfTarget].filter((id) => !edgesWithoutSource.some((e) => e.to === id));
    const depths = layerDepths(directedWithoutSource, roots);
    const targetLayer = depths.get(targetId);
    if (targetLayer === undefined) return false;

    return priorTargetsInSameFamily.every((t) => depths.get(t) === targetLayer);
};
