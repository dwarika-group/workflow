import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permitLeave } from 'middleware/permission.middleware';
import { listLeaves, createLeave, withdrawLeave, updateLeave } from './leaves.controller';
import { iList } from 'modules/timetables/timetables.validation';
import { iLeaveParam, iCreateLeave, iUpdateLeave } from './leaves.validation';

const router = safeRouter();

router.use([csrf, access]);

router.get('/list', listLeaves, [validate(iList)]);

router.use(
    group(permitLeave, (r) => {
        r.post('/create', createLeave, [validate(iCreateLeave)]);

        r.put('/:leave_id/modify', updateLeave, [validate(iLeaveParam), validate(iUpdateLeave)]);

        r.delete('/:leave_id/withdraw', withdrawLeave, [validate(iLeaveParam)]);
    }),
);

export = router;
