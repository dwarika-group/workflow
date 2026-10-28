import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import {
    listRepeating,
    checkRepeatingLimit,
    searchRepeating,
    createRepeating,
    discontinueRepeating,
} from './repeating.controller';
import {
    iRepeatingParam,
    iRepeatingCreate,
    iRepeatingListQuery,
    iRepeatingLimitCheck,
    iRepeatingSearchQuery,
} from './repeating.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group('/repeating', permit('PIPELINES', 'READ'), (r) => {
        r.get('/list', listRepeating, [validate(iRepeatingListQuery)]);
        r.get('/search', searchRepeating, [validate(iRepeatingSearchQuery)]);
    }),
);

router.use(
    group('/repeating', permit('PIPELINES', 'WRITE'), (r) => {
        r.get('/check', checkRepeatingLimit, [validate(iRepeatingLimitCheck)]);
        r.post('/create', createRepeating, [validate(iRepeatingCreate)]);
        r.delete('/:repeating_id/discontinue', discontinueRepeating, [validate(iRepeatingParam)]);
    }),
);

export = router;
