import { Request, Response, NextFunction } from 'express';
import { authenticate, AuthRequest } from './auth';
import { requireAdmin } from './admin';

export function authorizeAiCollector(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] as string;
  const expectedKey = process.env.AI_COLLECTOR_API_KEY;

  if (expectedKey && apiKey === expectedKey) {
    return next();
  }

  void authenticate(req as AuthRequest, res, () => requireAdmin(req as AuthRequest, res, next));
}
