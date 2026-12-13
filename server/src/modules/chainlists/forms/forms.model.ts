import { projectOptionsWhere } from 'modules/chainlists/chainlists.model';
import { list as listBlueprints } from 'modules/chainlists/timeline/timeline.service';
import { findProjects } from 'modules/pipelines/projects/projects.model';

export const findFormProjects = async (employeeId: string, isWrite: boolean) =>
    findProjects(await projectOptionsWhere(isWrite, employeeId), 'NEWEST');

type FormBlueprint = Awaited<ReturnType<typeof listBlueprints>>['blueprints'][number];

export const loadFormBlueprints = async () => {
    const { blueprints } = await listBlueprints();
    return new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));
};

export const findProjectForms = (rootId: string, blueprints: ReadonlyMap<string, FormBlueprint>) => {
    const visited = new Set<string>();
    const independent = new Set([rootId]);
    const pending = [rootId];
    const family: FormBlueprint[] = [];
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
    return { family, forms: family.filter(({ id, steps }) => independent.has(id) && steps.length > 0) };
};
