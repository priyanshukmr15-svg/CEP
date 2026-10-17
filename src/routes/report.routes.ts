import { Router } from 'express';
import * as reportController from '../controllers/report.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate);

router.get('/school', authorize('school_admin'), reportController.schoolReport);
router.get('/board', authorize('board_admin'), reportController.boardOverview);
router.get('/board/schools/:id', authorize('board_admin'), reportController.boardSchoolReport);

export default router;