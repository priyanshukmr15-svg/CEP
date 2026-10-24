import { Router } from 'express';
import * as authController from "../controllers/auth.controller.js"
import { authenticate } from "../middlewares/authenticate.js";

const router = Router();

router.post('/register', authController.register);          // parents
router.post('/register-student', authController.registerStudent); // students (full profile)
router.post('/login', authController.login);
router.get('/me', authenticate, authController.me);

export default router;