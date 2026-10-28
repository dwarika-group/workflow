import { safeRouter } from 'middleware/error.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access, refresh } from 'middleware/token.middleware';
import { refreshToken, revokeToken } from './token.controller';

const router = safeRouter();

router.use(csrf);

router.post('/refresh', refreshToken, [refresh]);

router.post('/revoke', revokeToken, [access]);

export = router;
