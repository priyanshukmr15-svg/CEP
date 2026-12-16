import { Router } from 'express';
import * as feedbackController from '../controllers/feedback.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { uploadFeedbackPhoto } from '../middlewares/uploadFeedbackPhoto.js';

const router = Router();

router.use(authenticate, authorize('student'));

router.get('/cycle', feedbackController.getCycle);
router.get('/questions', feedbackController.getQuestions);
router.get('/form-evidence', feedbackController.formEvidence);
router.get('/school-summary', feedbackController.schoolSummary);
router.post('/', feedbackController.submit);
router.post('/attachments', uploadFeedbackPhoto, feedbackController.uploadAttachment);

export default router;
