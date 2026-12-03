import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { validate } from 'middleware/validation.middleware';
import { list } from './leaderboard.controller';
import { iList } from './leaderboard.validation';

const router = safeRouter();

router.use(
    group(permit('PERFORMANCE', 'READ'), (r) => {
        r.get('/list', list, [validate(iList)]);
    }),
);

export = router;
