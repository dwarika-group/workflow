import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { analyze } from './analyze.controller';
import { iEmployeeParam, iQuery } from './analyze.validation';

const router = safeRouter();

router.use(
    group(permit('PERFORMANCE', 'READ'), (r) => {
        r.get('/:employee_id/show', analyze, [validate(iEmployeeParam), validate(iQuery)]);
    }),
);

export = router;
