import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { Prisma } from '@prisma/client';
import { AppError } from '../utils/helpers';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
  }

  if (err instanceof multer.MulterError) {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      success: false,
      message: tooLarge ? 'File vượt quá kích thước cho phép' : 'Dữ liệu upload không hợp lệ',
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') {
      return res.status(404).json({ success: false, message: 'Không tìm thấy dữ liệu' });
    }
    if (err.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'Dữ liệu đã tồn tại' });
    }
    if (err.code === 'P2003') {
      return res.status(400).json({ success: false, message: 'Liên kết dữ liệu không hợp lệ' });
    }
  }

  if (err instanceof SyntaxError
    && 'status' in err
    && (err as SyntaxError & { status?: number }).status === 400) {
    return res.status(400).json({ success: false, message: 'JSON không hợp lệ' });
  }

  const errorDetails: Record<string, unknown> = { name: err.name };
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    errorDetails.code = err.code;
    if (err.meta && typeof err.meta === 'object') {
      const meta = err.meta as Record<string, unknown>;
      const safeMeta: Record<string, string | string[]> = {};
      for (const key of ['modelName', 'table', 'column', 'constraint', 'target']) {
        const value = meta[key];
        if (typeof value === 'string') safeMeta[key] = value;
        else if (Array.isArray(value) && value.every((part) => typeof part === 'string')) {
          safeMeta[key] = value;
        }
      }
      if (Object.keys(safeMeta).length > 0) errorDetails.meta = safeMeta;
    }
  }
  const request = _req as Request & { user?: { id?: number } };
  console.error(JSON.stringify({
    level: 'error',
    event: 'http.unhandled_error',
    method: _req.method,
    path: _req.path,
    userId: request.user?.id,
    error: errorDetails,
  }));

  return res.status(500).json({
    success: false,
    message: 'Lỗi hệ thống',
  });
}
