interface FormBlueprint {
    id: string;
    steps: readonly {
        type: string;
        link_blueprint: { id: string } | null;
        setting_independent_form: boolean;
    }[];
}

export function findProjectForms<T extends FormBlueprint>(rootId: string, blueprints: ReadonlyMap<string, T>) {
    const visited = new Set<string>();
    const independent = new Set([rootId]);
    const pending = [rootId];
    const family: T[] = [];
    for (const id of pending) {
        if (visited.has(id)) continue;
        visited.add(id);
        const blueprint = blueprints.get(id);
        if (!blueprint) continue;
        family.push(blueprint);
        for (const step of blueprint.steps) {
            if (step.type !== 'LINK' || !step.link_blueprint) continue;
            pending.push(step.link_blueprint.id);
            if (step.setting_independent_form) independent.add(step.link_blueprint.id);
        }
    }
    return {
        family,
        forms: family.filter(({ id, steps }) => independent.has(id) && steps.length > 0),
        complete: family.length === visited.size,
    };
}
