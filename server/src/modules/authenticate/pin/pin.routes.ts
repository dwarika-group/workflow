import { safeRouter } from 'middleware/error.middleware';
import { csrf } from 'middleware/csrf.middleware';
import { access } from 'middleware/token.middleware';
import { validate } from 'middleware/validation.middleware';
import { remove, requestOtp, reset, unlock, verifyOtp } from './pin.controller';
import { iPin, iRemove, iRequest, iReset, iVerifyOtp } from './pin.validation';

const router = safeRouter();
router.use([csrf, access]);
router.post('/verify', unlock, [validate(iPin)]);
router.post('/otp/request', requestOtp, [validate(iRequest)]);
router.post('/otp/verify', verifyOtp, [validate(iVerifyOtp)]);
router.post('/reset', reset, [validate(iReset)]);
router.post('/remove', remove, [validate(iRemove)]);
export = router;
