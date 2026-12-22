import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { listWorkspaceTasks, searchWorkspaceTasks } from './workspace.controller';
import { iWorkspaceListQuery, iWorkspaceSearchQuery } from '../list.validation';

const router = safeRouter();

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/list', listWorkspaceTasks, [validate(iWorkspaceListQuery)]);
        r.get('/search', searchWorkspaceTasks, [validate(iWorkspaceSearchQuery)]);
    }),
);

export = router;
