import { Router } from 'express';
import * as entitiesController from '../controllers/entities.controller';
import * as watchlistController from '../controllers/watchlist.controller';
import { authenticate, optionalAuth } from '../middleware/auth';
import { validate } from '../utils/helpers';
import {
  searchValidation,
  feedValidation,
  trendingValidation,
  createEntityValidation,
  voteValidation,
  entityIdParam,
} from '../validators';

const router = Router();

router.get('/feed', validate(feedValidation), optionalAuth, entitiesController.getFeed);
router.get('/trending', validate(trendingValidation), optionalAuth, entitiesController.getTrending);
router.get('/search', validate(searchValidation), optionalAuth, entitiesController.searchEntities);
router.post('/:id/follow', authenticate, validate(entityIdParam), watchlistController.followEntity);
router.delete('/:id/follow', authenticate, validate(entityIdParam), watchlistController.unfollowEntity);
router.get('/:id', validate(entityIdParam), optionalAuth, entitiesController.getEntity);
router.post('/', authenticate, validate(createEntityValidation), entitiesController.createEntity);
router.post('/:id/vote', authenticate, validate(voteValidation), entitiesController.voteEntity);

export default router;
