import express from 'express';
import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import unplanned from './unplanned/unplanned.routes';
import delegated from './delegated/delegated.routes';
import repeating from './repeating/repeating.routes';
import { create, complete, postpone, withdraw, remarks } from './checklists.controller';
import { iTaskParam, iCreate, iPostpone, iRemarks } from './checklists.validation';

const router = express.Router();

router.use('/unplanned', unplanned);
router.use('/delegated', delegated);
router.use('/repeating', repeating);

const taskRouter = safeRouter();

taskRouter.use([csrf, access]);

taskRouter.use(
    group(permit('CHECKLISTS', 'READ'), (r) => {
        r.post('/create', create, [validate(iCreate)]);

        r.patch('/:task_id/complete', complete, [validate(iTaskParam)]);
        r.patch('/:task_id/remarks', remarks, [validate(iTaskParam), validate(iRemarks)]);
        r.patch('/:task_id/postpone', postpone, [validate(iTaskParam), validate(iPostpone)]);

        r.delete('/:task_id/withdraw', withdraw, [validate(iTaskParam)]);
    }),
);

router.use(taskRouter);

export = router;
