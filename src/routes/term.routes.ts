import { Router } from 'express';
import * as termController from '../controllers/term.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('platform_admin'));

router.get('/', termController.listTerms);
router.post('/', termController.createTerm);
router.post('/:id/activate', termController.activateTerm);

export default router;