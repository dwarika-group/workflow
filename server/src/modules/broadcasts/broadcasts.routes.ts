import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { permit } from 'middleware/permission.middleware';
import { list, search, create, withdraw, discontinue } from './broadcasts.controller';
import { iCreate, iBroadcastParam, iList, iSearch } from './broadcasts.validation';

const router = safeRouter();

router.use([csrf, access]);

router.use(
    group(permit('BROADCASTS', 'READ'), (r) => {
        r.get('/list', list, [validate(iList)]);
        r.get('/search', search, [validate(iSearch)]);
    }),
);

router.use(
    group(permit('BROADCASTS', 'WRITE'), (r) => {
        r.post('/create', create, [validate(iCreate)]);

        r.delete('/:broadcast_id/withdraw', withdraw, [validate(iBroadcastParam)]);
        r.patch('/:broadcast_id/discontinue', discontinue, [validate(iBroadcastParam)]);
    }),
);

export = router;
