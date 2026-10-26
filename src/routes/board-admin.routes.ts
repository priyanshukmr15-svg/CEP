import { Router } from 'express';
import * as boardAdminController from '../controllers/board-admin.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate);

router.get('/score-drops', authorize('board_admin'), boardAdminController.scoreDrops);

export default router;

