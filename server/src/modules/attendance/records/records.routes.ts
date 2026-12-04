import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { list, create, listDeviceOptions } from './records.controller';
import { iEmployeeParam, iList, iCreate } from './records.validation';

const router = safeRouter();

router.post('/create', create, [validate(iCreate)]);

router.use([csrf, access]);

router.use(
    group(permit('ATTENDANCE', 'READ'), (r) => {
        r.get('/device-options', listDeviceOptions);
        r.get('/:employee_id/list', list, [validate(iEmployeeParam), validate(iList)]);
    }),
);

export = router;
