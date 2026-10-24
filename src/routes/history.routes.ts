import { Router } from 'express';
import * as historyController from '../controllers/history.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('student', 'parent'));

router.get('/compare', historyController.compareTerms);
router.get('/', historyController.listHistory);
router.get('/:id', historyController.getSubmission);

export default router;
