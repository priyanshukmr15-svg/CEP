import { Router } from 'express';
import * as schoolController from '../controllers/school.controller.js';

const router = Router();

router.get('/', schoolController.listBoards);

export default router;