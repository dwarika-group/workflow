import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { group } from 'middleware/group.middleware';
import { permit } from 'middleware/permission.middleware';
import { list, search, create, modify, withdraw } from './discredits.controller';
import { iDeducteeParam, iDiscreditParam, iList, iSearch, iCreate, iModify } from './discredits.validation';

const router = safeRouter();

router.use(
    group(permit('PERFORMANCE', 'READ'), (r) => {
        r.get('/:deductee_id/list', list, [validate(iDeducteeParam), validate(iList)]);

        r.get('/:deductee_id/search', search, [validate(iDeducteeParam), validate(iSearch)]);
    }),
);

router.use(
    group(permit('PERFORMANCE', 'WRITE'), (r) => {
        r.post('/create', create, [validate(iCreate)]);

        r.put('/:discredit_id/modify', modify, [validate(iDiscreditParam), validate(iModify)]);

        r.delete('/:discredit_id/withdraw', withdraw, [validate(iDiscreditParam)]);
    }),
);

export = router;
