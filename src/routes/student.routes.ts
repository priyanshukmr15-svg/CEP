import { Router } from 'express';
import * as studentController from '../controllers/student.controller.js';
import { authenticate } from "../middlewares/authenticate.js";
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('student'));

router.post('/profile', studentController.createProfile);
router.get('/me', studentController.getMyProfile);
router.patch('/profile/files', studentController.updateFileUrls);

export default router;