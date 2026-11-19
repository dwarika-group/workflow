import { safeRouter } from 'middleware/error.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { validate } from 'middleware/validation.middleware';
import { change, remove, requestOtp, reset, setup, status, unlock, verifyOtp } from './pin.controller';
import { iChange, iPin, iRemove, iRequest, iVerifyOtp } from './pin.validation';

const router = safeRouter();
router.use([csrf, access]);
router.get('/status', status);
router.post('/setup', setup, [validate(iChange)]);
router.post('/verify', unlock, [validate(iPin)]);
router.post('/otp/request', requestOtp, [validate(iRequest)]);
router.post('/otp/verify', verifyOtp, [validate(iVerifyOtp)]);
router.post('/change', change, [validate(iChange)]);
router.post('/reset', reset, [validate(iChange)]);
router.post('/remove', remove, [validate(iRemove)]);
export = router;
