import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { listWorkspaceTasks, searchWorkspaceTasks } from './workspace.controller';
import { iChainlistListQuery, iChainlistSearchQuery } from '../list.validation';

const router = safeRouter();

router.use(
    group(permit('CHAINLISTS', 'READ'), (r) => {
        r.get('/list', listWorkspaceTasks, [validate(iChainlistListQuery)]);
        r.get('/search', searchWorkspaceTasks, [validate(iChainlistSearchQuery)]);
    }),
);

export = router;
