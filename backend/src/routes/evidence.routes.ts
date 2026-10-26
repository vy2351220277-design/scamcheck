import { Router } from 'express';
import * as evidenceController from '../controllers/evidence.controller';
import { authenticate } from '../middleware/auth';
import { upload } from '../middleware/upload';
import { validate } from '../utils/helpers';
import { uploadEvidenceValidation, entityIdParam } from '../validators';

const router = Router();

router.post(
  '/',
  authenticate,
  upload.single('image'),
  validate(uploadEvidenceValidation),
  evidenceController.uploadEvidence
);
router.get('/entity/:id', validate(entityIdParam), evidenceController.getEntityEvidence);

export default router;
