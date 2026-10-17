import { Router } from 'express';
import * as approvalController from '../controllers/school-approval.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate);

router.get('/mine', authorize('school_admin'), approvalController.mine);
router.get('/', authorize('board_admin'), approvalController.list);
router.patch('/:id', authorize('board_admin'), approvalController.decide);

export default router;