import { Router } from 'express';
import * as otpController from '../controllers/otp.controller.js';

const router = Router();

// Rate limiting for these routes is applied globally in app.ts (see authLimiter)
router.post('/send', otpController.sendOtp);
router.post('/verify-account', otpController.verifyAccount);
router.post('/reset-password', otpController.resetPassword);

export default router;

