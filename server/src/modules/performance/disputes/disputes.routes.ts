import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { list, search } from './disputes.controller';
import { iEmployeeParam, iQuery, iSearch } from './disputes.validation';

const router = safeRouter();

router.use(
    group(permit('PERFORMANCE', 'READ'), (r) => {
        r.get('/:employee_id/list', list, [validate(iEmployeeParam), validate(iQuery)]);
        r.get('/:employee_id/search', search, [validate(iEmployeeParam), validate(iSearch)]);
    }),
);

export = router;
