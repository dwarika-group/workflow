import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { iRemarks } from 'modules/checklists/checklists.validation';
import { list, search, discontinue, listBlueprint, remarks } from './repeating.controller';
import { iRepeatingParam, iList, iSearch, iBlueprint } from './repeating.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group(permit('CHECKLISTS', 'READ'), (r) => {
        r.get('/list', list, [validate(iList)]);
        r.get('/search', search, [validate(iSearch)]);
        r.delete('/:repeating_id/discontinue', discontinue, [validate(iRepeatingParam)]);
        r.patch('/:repeating_id/remarks', remarks, [validate(iRepeatingParam), validate(iRemarks)]);
        r.get('/blueprint/list', listBlueprint, [validate(iBlueprint)]);
    }),
);

export = router;
