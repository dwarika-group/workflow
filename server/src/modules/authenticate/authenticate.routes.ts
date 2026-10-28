import express from 'express';
import otp from './otp/otp.routes';
import token from './token/token.routes';

const router = express.Router();

router.use('/otp', otp);
router.use('/token', token);

export = router;
