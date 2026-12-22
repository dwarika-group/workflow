import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { permit } from 'middleware/permission.middleware';
import { iFormListQuery, iFormSearchQuery } from '../list.validation';
import { findForms, getForms } from './forms.controller';

const router = safeRouter();
router.use(permit('CHAINLISTS', 'READ'));
router.get('/list', getForms, [validate(iFormListQuery)]);
router.get('/search', findForms, [validate(iFormSearchQuery)]);
export = router;
