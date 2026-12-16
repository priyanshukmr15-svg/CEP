import { Router } from 'express';
import * as facilityController from '../controllers/facility.controller.js';
import { authenticate, optionalAuthenticate } from '../middlewares/authenticate.js';
import { authorize } from '../middlewares/authorize.js';
import { uploadFacilityEvidence } from '../middlewares/uploadFacilityEvidence.js';

const router = Router();

// Public/student download (allowed for anyone only when claim is public; non-public only for own school_admin)
router.get('/evidence-files/:fileId/download', optionalAuthenticate, facilityController.downloadEvidenceFile);

router.use(authenticate, authorize('school_admin'));

router.post('/claims/:claimId/evidence-files', uploadFacilityEvidence, facilityController.uploadEvidenceFiles);
router.delete('/evidence-files/:fileId', facilityController.deleteEvidenceFile);
router.post('/custom', facilityController.createCustomFacility);
router.patch('/custom/:facilityId', facilityController.updateCustomFacility);
router.delete('/custom/:facilityId', facilityController.deleteCustomFacility);
router.put('/', facilityController.saveFacility);
router.get('/', facilityController.listFacilities);

export default router;
