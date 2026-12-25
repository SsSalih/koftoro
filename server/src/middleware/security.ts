import type { Request, Response, NextFunction, RequestHandler } from 'express';

const SUSPICIOUS_PATH_PATTERNS: RegExp[] = [
  /^\/\.env(\.|$|\/)/i,
  /^\/\.git(\/|$)/i,
  /^\/\.aws(\/|$)/i,
  /^\/\.htaccess$/i,
  /^\/\.htpasswd$/i,
  /^\/wp-login\.php$/i,
  /^\/wp-admin(\/|$)/i,
  /^\/wp-content(\/|$)/i,
  /^\/wp-includes(\/|$)/i,
  /^\/xmlrpc\.php$/i,
  /^\/phpmyadmin(\/|$)/i,
  /^\/pma(\/|$)/i,
  /^\/cgi-bin(\/|$)/i,
  /^\/actuator(\/|$)/i,
];

export const securityHeaders: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-XSS-Protection', '0');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');

  const proto = req.headers['x-forwarded-proto'];
  const isHttps = req.secure || proto === 'https' || (Array.isArray(proto) && proto[0] === 'https');
  if (isHttps) {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }

  next();
};

export const blockSuspiciousPaths: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const pathOnly = (req.path || '/').replace(/\/{2,}/g, '/');
  if (SUSPICIOUS_PATH_PATTERNS.some((re) => re.test(pathOnly))) {
    res.status(404).type('text/plain').send('Not Found');
    return;
  }
  next();
};

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message: string;
  keyPrefix: string;
  maxEntries?: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

function getClientIp(req: Request): string {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return ip.replace(/^::ffff:/, '');
}

export function createRateLimiter(options: RateLimiterOptions): RequestHandler {
  const { windowMs, max, message, keyPrefix, maxEntries = 20_000 } = options;
  const buckets = new Map<string, Bucket>();

  const cleanupInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) {
        buckets.delete(key);
      }
    }
  }, Math.max(windowMs, 60_000));
  cleanupInterval.unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${keyPrefix}:${getClientIp(req)}`;
    let bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= maxEntries) {
        // Evict oldest expired entries first, or oldest inserted key to bound memory under floods
        for (const [k, b] of buckets) {
          if (b.resetAt <= now) {
            buckets.delete(k);
          }
          if (buckets.size < maxEntries) break;
        }
        if (buckets.size >= maxEntries) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey !== undefined) {
            buckets.delete(oldestKey);
          }
        }
      }
      bucket = { count: 1, resetAt: now + windowMs };
      buckets.set(key, bucket);
    } else {
      bucket.count += 1;
    }

    const remaining = Math.max(0, max - bucket.count);
    const resetSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (bucket.count > max) {
      res.setHeader('Retry-After', String(resetSeconds));
      res.status(429).json({ error: message });
      return;
    }

    next();
  };
}
