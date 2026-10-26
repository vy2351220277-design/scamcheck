import { Router } from 'express';
import * as adminController from '../controllers/admin.controller';
import * as aiCollectorController from '../controllers/aiCollector.controller';
import { authorizeAiCollector } from '../middleware/aiCollector';
import { validate } from '../utils/helpers';
import { collectorIngestionValidation, runAiCollectorValidation } from '../validators';

const router = Router();

router.use(authorizeAiCollector);

router.post('/data', validate(collectorIngestionValidation), adminController.ingestAiData);
router.post('/run', validate(runAiCollectorValidation), aiCollectorController.runAiCollector);
router.get('/status', aiCollectorController.getAiCollectorStatus);

export default router;
