import { safeRouter } from 'middleware/error.middleware';
import { showHealth } from './health.controller';

const router = safeRouter();

router.get('/', showHealth);

export = router;
