import { Router } from 'express';
import * as reportsController from '../controllers/reports.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../utils/helpers';
import { param } from 'express-validator';
import {
  createReportValidation,
  createEntityWithReportValidation,
} from '../validators';

const router = Router();

router.get(
  '/entity/:entityId',
  validate([param('entityId').isInt({ min: 1 })]),
  reportsController.getEntityReports
);

router.post('/', authenticate, validate(createReportValidation), reportsController.createReport);
router.post(
  '/with-entity',
  authenticate,
  validate(createEntityWithReportValidation),
  reportsController.createEntityWithReport
);
router.get('/mine', authenticate, reportsController.getMyReports);

export default router;
