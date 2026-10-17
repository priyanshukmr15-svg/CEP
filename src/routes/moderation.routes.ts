import { Router } from 'express';
import * as moderationController from '../controllers/moderation.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate);

router.get('/comments/pending', authorize('board_admin'), moderationController.pendingComments);
router.patch(
  '/comments/:submissionId/:questionId',
  authorize('board_admin'),
  moderationController.decideComment,
);
router.get('/comments/approved', authorize('school_admin'), moderationController.approvedComments);

export default router;