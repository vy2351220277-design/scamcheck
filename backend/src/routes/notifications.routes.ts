import { Router } from 'express';
import * as notificationsController from '../controllers/notifications.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../utils/helpers';
import { entityIdParam, paginationValidation } from '../validators';

const router = Router();

router.use(authenticate);
router.get('/', validate(paginationValidation), notificationsController.getNotifications);
router.patch('/read-all', notificationsController.markAllNotificationsRead);
router.patch('/:id/read', validate(entityIdParam), notificationsController.markNotificationRead);

export default router;
