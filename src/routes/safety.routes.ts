import { Router } from 'express';
import * as safetyController from '../controllers/safety.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate);

router.post('/', authorize('student', 'parent'), safetyController.createReport);
router.get('/mine', authorize('student', 'parent'), safetyController.myReports);
router.get('/', authorize('board_admin'), safetyController.boardReports);
router.patch('/:id', authorize('board_admin'), safetyController.updateReport);

export default router;