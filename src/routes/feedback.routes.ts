import { Router } from 'express';
import * as feedbackController from '../controllers/feedback.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('student', 'parent'));

router.get('/cycle', feedbackController.getCycle);
router.get('/questions', feedbackController.getQuestions);
router.post('/', feedbackController.submit);

export default router;