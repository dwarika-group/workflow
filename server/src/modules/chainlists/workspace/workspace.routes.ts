import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { listWorkspaceTasks, searchWorkspaceTasks } from './workspace.controller';
import { iBlueprintParam, iWorkspaceListQuery, iWorkspaceSearchQuery } from './workspace.validation';

const router = safeRouter();

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/workspace/blueprint/:blueprint_id/list', listWorkspaceTasks, [
            validate(iBlueprintParam),
            validate(iWorkspaceListQuery),
        ]);
        r.get('/workspace/blueprint/:blueprint_id/search', searchWorkspaceTasks, [
            validate(iBlueprintParam),
            validate(iWorkspaceSearchQuery),
        ]);
    }),
);

export = router;
