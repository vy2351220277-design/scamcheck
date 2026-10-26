import { Router } from 'express';
import * as commentsController from '../controllers/comments.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../utils/helpers';
import {
  createCommentValidation,
  replyValidation,
  reportCommentValidation,
  entityIdParam,
} from '../validators';

const router = Router();

router.get(
  '/entity/:id',
  validate(entityIdParam),
  commentsController.getEntityComments
);
router.post('/', authenticate, validate(createCommentValidation), commentsController.createComment);
router.post('/:id/reply', authenticate, validate(replyValidation), commentsController.replyComment);
router.post(
  '/:id/report',
  authenticate,
  validate(reportCommentValidation),
  commentsController.reportComment
);

export default router;
