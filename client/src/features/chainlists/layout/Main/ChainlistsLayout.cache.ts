import { updateStoredList } from 'services/indexedDb';
import type { IndexedDbStore } from 'services/indexedDb';
import type { ChainlistBlueprintData } from 'features/chainlists/shared/series/BlueprintItem.types';
import type { ChainlistProjectData } from 'features/chainlists/shared/series/ProjectItem.types';

export const CHAINLIST_BLUEPRINTS_STORE: IndexedDbStore = 'ListChainlistBlueprints';
export const CHAINLIST_PROJECTS_STORE: IndexedDbStore = 'ListChainlistProjects';

export const updateChainlistBlueprints = (
    employeeId: string,
    update: (blueprints: ChainlistBlueprintData[]) => ChainlistBlueprintData[],
) => updateStoredList<ChainlistBlueprintData>(employeeId, CHAINLIST_BLUEPRINTS_STORE, update);

export const updateChainlistProjects = (
    employeeId: string,
    update: (projects: ChainlistProjectData[]) => ChainlistProjectData[],
) => updateStoredList<ChainlistProjectData>(employeeId, CHAINLIST_PROJECTS_STORE, update);
