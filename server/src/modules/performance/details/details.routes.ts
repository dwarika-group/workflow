import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { show } from './details.controller';
import { iEmployeeParam, iQuery } from './details.validation';

const router = safeRouter();

router.use(
    group(permit('PERFORMANCE', 'READ'), (r) => {
        r.get('/:employee_id/show', show, [validate(iEmployeeParam), validate(iQuery)]);
    }),
);

export = router;
