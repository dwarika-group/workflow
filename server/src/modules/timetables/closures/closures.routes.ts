import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { listClosures, createClosure, withdrawClosure, updateClosure } from './closures.controller';
import { iList } from 'modules/timetables/timetables.validation';
import { iClosureParam, iCreateClosure, iUpdateClosure } from './closures.validation';

const router = safeRouter();

router.use([csrf, access]);

router.get('/list', listClosures, [validate(iList)]);

router.use(
    group(permit('TIMETABLES', 'WRITE'), (r) => {
        r.post('/create', createClosure, [validate(iCreateClosure)]);

        r.put('/:closure_id/modify', updateClosure, [validate(iClosureParam), validate(iUpdateClosure)]);

        r.delete('/:closure_id/withdraw', withdrawClosure, [validate(iClosureParam)]);
    }),
);

export = router;
