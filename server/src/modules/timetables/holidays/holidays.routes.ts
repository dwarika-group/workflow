import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { listHolidays, updateHoliday } from './holidays.controller';
import { iList } from 'modules/timetables/timetables.validation';
import { iHolidayParam, iUpdateHoliday } from './holidays.validation';

const router = safeRouter();

router.use([csrf, access]);

router.get('/list', listHolidays, [validate(iList)]);

router.use(
    group(permit('TIMETABLES', 'WRITE'), (r) => {
        r.put('/:holiday_id/modify', updateHoliday, [validate(iHolidayParam), validate(iUpdateHoliday)]);
    }),
);

export = router;
