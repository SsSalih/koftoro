import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown> | unknown
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: err.issues[0]?.message ?? 'Geçersiz istek verisi.',
      details: err.issues,
    });
    return;
  }

  if (err && typeof err === 'object' && 'type' in err && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Geçersiz JSON gövdesi.' });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err) {
    const code = String((err as { code?: string }).code);
    if (code === 'ERR_SQLITE_ERROR') {
      const msg = (err as { message?: string }).message ?? '';
      if (msg.includes('UNIQUE constraint')) {
        res.status(409).json({ error: 'Bu kayıt zaten mevcut.' });
        return;
      }
      if (msg.includes('FOREIGN KEY constraint')) {
        res.status(400).json({ error: 'Geçersiz ilişkili kayıt.' });
        return;
      }
    }
  }

  console.error('[koftoro] Unhandled error:', err);
  res.status(500).json({ error: 'Sunucu hatası oluştu.' });
}
