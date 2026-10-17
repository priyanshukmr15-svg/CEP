import { Router } from 'express';
import * as evidenceController from '../controllers/evidence.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('school_admin'));

router.post('/', evidenceController.addEvidence);
router.get('/', evidenceController.listEvidence);

export default router;