import { validate } from 'middleware/validation.middleware';
import { safeRouter } from 'middleware/error.middleware';
import { requestOtp, verifyOtp } from './otp.controller';
import { iRequest, iVerify } from './otp.validation';

const router = safeRouter();

router.post('/request', requestOtp, [validate(iRequest)]);

router.post('/verify', verifyOtp, [validate(iVerify)]);

export = router;
