import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { list, search, verify, revision } from './delegated.controller';
import { iRevision } from 'modules/checklists/checklists.validation';
import { iTaskParam, iList, iSearch } from './delegated.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group(permit('CHECKLISTS', 'WRITE'), (r) => {
        r.get('/list', list, [validate(iList)]);
        r.get('/search', search, [validate(iSearch)]);
        r.patch('/:task_id/verify', verify, [validate(iTaskParam)]);
        r.patch('/:task_id/revision', revision, [validate(iTaskParam), validate(iRevision)]);
    }),
);

export = router;
