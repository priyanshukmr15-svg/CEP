import { Router } from 'express';
import * as safetyController from '../controllers/safety.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { uploadIssueProof } from '../middlewares/uploadIssueProof.js';

const router = Router();

router.use(authenticate);

// Student / parent
router.post('/', authorize('student', 'parent'), safetyController.createReport);
router.get('/mine', authorize('student', 'parent'), safetyController.myReports);
router.get('/mine/:id', authorize('student', 'parent'), safetyController.myReportDetail);
router.post('/mine/:id/confirm', authorize('student', 'parent'), safetyController.confirmFix);

// School admin
router.get('/school', authorize('school_admin'), safetyController.schoolReports);
router.get('/school/:id', authorize('school_admin'), safetyController.schoolReportDetail);
router.post('/school/:id/acknowledge', authorize('school_admin'), safetyController.acknowledge);
router.post(
  '/school/:id/resolve',
  authorize('school_admin'),
  uploadIssueProof,
  safetyController.resolveWithProof,
);

// Proof files: access is checked inside the service (reporter / own school / own board)
router.get(
  '/attachments/:attachmentId',
  authorize('student', 'parent', 'school_admin', 'board_admin'),
  safetyController.downloadAttachment,
);

// Board admin
router.get('/board/:id', authorize('board_admin'), safetyController.boardReportDetail);
router.post('/board/:id/reveal-reporter', authorize('board_admin'), safetyController.revealReporter);
router.get('/', authorize('board_admin'), safetyController.boardReports);
router.patch('/:id', authorize('board_admin'), safetyController.updateReport);

export default router;
