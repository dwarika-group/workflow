export interface LinkEdge {
    blueprint_id: string;
    link_blueprint_id: string | null;
}

type Graph = Map<string, string[]>;

export const buildLinkGraph = (edges: LinkEdge[]): Graph => {
    const graph: Graph = new Map();
    for (const { blueprint_id, link_blueprint_id } of edges) {
        if (!link_blueprint_id) continue;
        if (!graph.has(blueprint_id)) graph.set(blueprint_id, []);
        graph.get(blueprint_id)!.push(link_blueprint_id);
    }
    return graph;
};

export const buildReverseLinkGraph = (edges: LinkEdge[]): Graph => {
    const graph: Graph = new Map();
    for (const { blueprint_id, link_blueprint_id } of edges) {
        if (!link_blueprint_id) continue;
        if (!graph.has(link_blueprint_id)) graph.set(link_blueprint_id, []);
        graph.get(link_blueprint_id)!.push(blueprint_id);
    }
    return graph;
};

export const buildFamilyGraph = (edges: LinkEdge[]): Graph => {
    const graph: Graph = new Map();
    const addEdge = (a: string, b: string) => {
        if (!graph.has(a)) graph.set(a, []);
        graph.get(a)!.push(b);
    };
    for (const { blueprint_id, link_blueprint_id } of edges) {
        if (!link_blueprint_id) continue;
        addEdge(blueprint_id, link_blueprint_id);
        addEdge(link_blueprint_id, blueprint_id);
    }
    return graph;
};

export const isReachable = (graph: Graph, fromId: string, toId: string): boolean => {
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

export const findReachableIds = (graph: Graph, fromId: string): string[] => {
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

    return [...visited];
};
