import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { list, search, discontinue, listBlueprint, previewBackfill } from './repeating.controller';
import { iBackfillPreview } from 'modules/checklists/checklists.validation';
import { iRepeatingParam, iList, iSearch, iBlueprint } from './repeating.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group(permit('CHECKLISTS', 'READ'), (r) => {
        r.post('/backfill/preview', previewBackfill, [validate(iBackfillPreview)]);
        r.get('/list', list, [validate(iList)]);
        r.get('/search', search, [validate(iSearch)]);
        r.delete('/:repeating_id/discontinue', discontinue, [validate(iRepeatingParam)]);
        r.get('/blueprint/list', listBlueprint, [validate(iBlueprint)]);
    }),
);

export = router;
