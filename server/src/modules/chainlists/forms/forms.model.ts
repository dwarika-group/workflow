import { projectOptionsWhere } from 'modules/chainlists/chainlists.model';
import { list as listBlueprints } from 'modules/chainlists/timeline/timeline.service';
import { findProjects } from 'modules/pipelines/projects/projects.model';

export const findFormProjects = async (employeeId: string, isWrite: boolean) =>
    findProjects(await projectOptionsWhere(isWrite, employeeId), 'NEWEST');

export const loadFormBlueprints = async () => {
    const { blueprints } = await listBlueprints();
    return new Map(blueprints.map((blueprint) => [blueprint.id, blueprint]));
};
