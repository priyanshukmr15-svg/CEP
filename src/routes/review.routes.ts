import { Router } from 'express';
import * as reviewController from '../controllers/review.controller.js';
import { authenticate } from "../middlewares/authenticate.js"
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('school_admin', 'board_admin'));

router.get('/students', reviewController.listStudents);
router.get('/children', reviewController.listChildren);
router.patch('/students/:id', reviewController.reviewStudent);
router.patch('/children/:id', reviewController.reviewChild);

export default router;