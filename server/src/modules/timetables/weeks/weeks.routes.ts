import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { listWeeks, updateWeek } from './weeks.controller';
import { iDayParam, iUpdateWeek } from './weeks.validation';

const router = safeRouter();

router.use([csrf, access]);

router.get('/list', listWeeks);

router.use(
    group(permit('TIMETABLES', 'WRITE'), (r) => {
        r.put('/:day/modify', updateWeek, [validate(iDayParam), validate(iUpdateWeek)]);
    }),
);

export = router;
