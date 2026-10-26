import { Router } from 'express';
import * as watchlistController from '../controllers/watchlist.controller';
import { authenticate } from '../middleware/auth';
import { validate } from '../utils/helpers';
import { paginationValidation } from '../validators';

const router = Router();

router.use(authenticate);
router.get('/', validate(paginationValidation), watchlistController.getWatchlist);

export default router;
