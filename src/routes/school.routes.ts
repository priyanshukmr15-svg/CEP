import { Router } from 'express';
import * as schoolController from '../controllers/school.controller.js';

const router = Router();

router.post('/register', schoolController.registerSchool);
router.get('/', schoolController.searchSchools);

export default router;