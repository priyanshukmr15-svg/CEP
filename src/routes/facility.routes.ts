import { Router } from 'express';
import * as facilityController from '../controllers/facility.controller.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';

const router = Router();

router.use(authenticate, authorize('school_admin'));

router.put('/', facilityController.saveFacility);
router.get('/', facilityController.listFacilities);

export default router;