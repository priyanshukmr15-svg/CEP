import { Router } from 'express';
import * as childController from '../controllers/child.controller.js';
import { authenticate } from "../middlewares/authenticate.js"
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('parent'));

router.post('/', childController.createChild);
router.get('/', childController.listChildren);

export default router;