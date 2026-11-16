import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import { authenticate } from '../middleware/auth';
import { requireAdmin } from '../middleware/admin';
import { validate } from '../utils/helpers';
import {
  updateStatusValidation,
  createAiDataValidation,
  entityIdParam,
} from '../validators';
import { body, param, query } from 'express-validator';

const router = Router();

router.use(authenticate, requireAdmin);

// Dashboard
router.get('/dashboard', adminController.getDashboard);
router.get(
  '/analytics',
  validate([query('days').optional().isIn(['7', '30']).withMessage('days phải là 7 hoặc 30')]),
  adminController.getAiAnalytics
);

// Users
router.get('/users', adminController.getUsers);
router.patch(
  '/users/:id/status',
  validate([
    param('id').isInt({ min: 1 }),
    body('isActive').isBoolean(),
  ]),
  adminController.updateUserStatus
);

// Entities
router.get('/entities', adminController.getEntities);
router.patch(
  '/entities/:id/status',
  validate([
    ...updateStatusValidation,
    body('status').optional().isIn(['PENDING', 'VERIFIED', 'REJECTED']),
    body('severity').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
  ]),
  adminController.updateEntityStatus
);
router.delete('/entities/:id', validate(entityIdParam), adminController.deleteEntity);

// Reports
router.get('/reports', adminController.getReports);
router.patch(
  '/reports/:id/status',
  validate([
    ...updateStatusValidation,
    body('status').isIn(['PENDING', 'APPROVED', 'REJECTED']),
  ]),
  adminController.updateReportStatus
);

// Comments
router.get('/comments', adminController.getComments);
router.patch(
  '/comments/:id/status',
  validate([
    ...updateStatusValidation,
    body('status').isIn(['PENDING', 'APPROVED', 'REJECTED']),
  ]),
  adminController.updateCommentStatus
);
router.delete('/comments/:id', validate(entityIdParam), adminController.deleteComment);

// Evidence
router.get('/evidence', adminController.getEvidence);
router.delete('/evidence/:id', validate(entityIdParam), adminController.deleteEvidence);

// Votes
router.get('/votes', adminController.getVotes);

// Comment Reports
router.get('/comment-reports', adminController.getCommentReports);
router.patch(
  '/comment-reports/:id/status',
  validate([
    param('id').isInt({ min: 1 }),
    body('status').isIn(['PENDING', 'REVIEWED', 'DISMISSED']),
  ]),
  adminController.updateCommentReportStatus
);

// AI Collected Data
router.get(
  '/ai-data',
  validate([
    query('status').optional().isIn(['PENDING', 'APPROVED', 'REJECTED']),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 50 }),
  ]),
  adminController.getAiData,
);
router.post('/ai-data', validate(createAiDataValidation), adminController.createAiData);
router.post('/ai-data/:id/approve', validate(entityIdParam), adminController.approveAiData);
router.post('/ai-data/:id/reject', validate(entityIdParam), adminController.rejectAiData);

export default router;
