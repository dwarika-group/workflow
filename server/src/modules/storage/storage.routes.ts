import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { storageUpload } from 'middleware/upload.middleware';
import { list, search, create, modify, remove, show } from './storage.controller';
import { iFileParam, iList, iModify, iSearch, iShow } from './storage.validation';
import { optionalAccess } from './storage.auth.middleware';

const router = safeRouter();

router.get('/:file_id/show', show, [validate(iFileParam), optionalAccess, validate(iShow)]);

router.use([csrf, access]);

router.use(
    group(permit('STORAGE', 'READ'), (r) => {
        r.get('/list', list, [validate(iList)]);
        r.get('/search', search, [validate(iSearch)]);
        r.post('/create', create, [storageUpload]);
        r.put('/:file_id/modify', modify, [validate(iFileParam), validate(iModify)]);
        r.delete('/:file_id/remove', remove, [validate(iFileParam)]);
    }),
);

export = router;
