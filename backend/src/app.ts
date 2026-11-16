import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { AppRateLimitConfig, getRateLimitConfig } from './config/rateLimit';
import { errorHandler } from './middleware/errorHandler';

import authRoutes from './routes/auth.routes';
import entitiesRoutes from './routes/entities.routes';
import reportsRoutes from './routes/reports.routes';
import commentsRoutes from './routes/comments.routes';
import evidenceRoutes from './routes/evidence.routes';
import adminRoutes from './routes/admin.routes';
import aiCollectorRoutes from './routes/aiCollector.routes';
import notificationsRoutes from './routes/notifications.routes';
import watchlistRoutes from './routes/watchlist.routes';
import { getEvidenceImage } from './controllers/evidence.controller';

interface CreateAppOptions {
  rateLimitConfig?: AppRateLimitConfig;
}

function createSensitiveAuthLimiter(rule: AppRateLimitConfig['auth'], message: string) {
  return rateLimit({
    windowMs: rule.windowMs,
    max: rule.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ success: false, message }),
  });
}

export function createApp(options: CreateAppOptions = {}) {
  const app = express();
  if (env.nodeEnv === 'production') app.set('trust proxy', 1);
  const rateLimits = options.rateLimitConfig || getRateLimitConfig(env.nodeEnv);

  app.use(helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));

  app.use(cors({
    origin: env.frontendUrls,
    credentials: true,
  }));

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  const apiLimiter = rateLimit({
    windowMs: rateLimits.api.windowMs,
    max: rateLimits.api.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => /^\/api\/auth\/(?:login|register)\/?(?:\?|$)/.test(req.originalUrl),
    handler: (_req, res) => res.status(429).json({
      success: false,
      message: 'Quá nhiều yêu cầu. Vui lòng thử lại sau.',
    }),
  });
  app.use('/api', apiLimiter);

  app.use('/api/auth/login', createSensitiveAuthLimiter(
    rateLimits.auth,
    'Quá nhiều lần đăng nhập. Vui lòng thử lại sau.',
  ));
  app.use('/api/auth/register', createSensitiveAuthLimiter(
    rateLimits.auth,
    'Quá nhiều lần đăng ký. Vui lòng thử lại sau.',
  ));

  app.get('/uploads/:filename', getEvidenceImage);

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, message: 'SCAMCHECK API is running', timestamp: new Date().toISOString() });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/entities', entitiesRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/comments', commentsRoutes);
  app.use('/api/evidence', evidenceRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/ai-collector', aiCollectorRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/watchlist', watchlistRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ success: false, message: 'Không tìm thấy API' });
  });

  app.use(errorHandler);

  return app;
}

const app = createApp();
export default app;
