import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { listWorkspaceTasks, searchWorkspaceTasks } from './workspace.controller';
import { iWorkspaceListQuery, iWorkspaceSearchQuery } from './workspace.validation';

const router = safeRouter();

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/workspace/list', listWorkspaceTasks, [validate(iWorkspaceListQuery)]);
        r.get('/workspace/search', searchWorkspaceTasks, [validate(iWorkspaceSearchQuery)]);
    }),
);

export = router;
