import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { list, search } from './unplanned.controller';
import { iList, iSearch } from './unplanned.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group(permit('CHECKLISTS', 'READ'), (r) => {
        r.get('/list', list, [validate(iList)]);
        r.get('/search', search, [validate(iSearch)]);
    }),
);

export = router;
