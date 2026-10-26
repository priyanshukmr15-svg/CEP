import { Router } from 'express';
import * as questionController from '../controllers/question.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate);

// Board admin
router.post('/', authorize('board_admin'), questionController.createQuestion);
router.get('/', authorize('board_admin'), questionController.listBoardQuestions);

// School admin
router.get('/school', authorize('school_admin'), questionController.listSchoolQuestions);
router.post('/school/:id/answer', authorize('school_admin'), questionController.answerQuestion);

export default router;

