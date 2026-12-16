import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import * as crypto from 'crypto';
import { performance } from 'perf_hooks';
import * as url from 'url';
import { RequestContext, RequestContextStore } from '../logger/request-context';

@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: Request, res: Response, next: NextFunction): void {
    const correlationId = (req.headers['x-correlation-id'] || req.headers['X-Correlation-ID']) as string || crypto.randomUUID();
    res.setHeader('X-Correlation-ID', correlationId);
    req['correlationId'] = correlationId;

    const store: RequestContextStore = {
      correlationId,
      get userId() {
        return (req as any).user?.id || undefined;
      }
    };

    RequestContext.run(store, () => {
      const startTime = performance.now();
      const { method, originalUrl, ip } = req;
      const userAgent = req.get('user-agent') || '';

      res.on('finish', () => {
        const { statusCode } = res;
        const duration = (performance.now() - startTime).toFixed(2);
        const contentLength = res.get('content-length') || '0';
        const userId = (req as any).user?.id || 'anonymous';

        const sanitizedUrl = this.sanitizeUrl(originalUrl);
        const logMessage = `${method} ${sanitizedUrl} ${statusCode} - ${contentLength}b - ${duration}ms [${ip}] "${userAgent}" [User: ${userId}] [CID: ${correlationId}]`;

        if (statusCode >= 500) {
          this.logger.error(logMessage);
        } else if (statusCode >= 400) {
          this.logger.warn(logMessage);
        } else {
          this.logger.log(logMessage);
        }
      });

      next();
    });
  }

  private sanitizeUrl(urlString: string): string {
    try {
      const parsed = url.parse(urlString, true);
      if (!parsed.query || Object.keys(parsed.query).length === 0) {
        return urlString;
      }
      const sensitiveSubstrings = ['password', 'token', 'apikey', 'api-key', 'secret', 'authorization', 'bearer', 'key'];
      const sensitiveExactKeys = new Set([
        'code',
        'state',
        'ticket',
        'openid.sig',
        'openid.assoc_handle',
      ]);
      let modified = false;
      for (const key of Object.keys(parsed.query)) {
        const lower = key.toLowerCase();
        if (
          sensitiveExactKeys.has(lower) ||
          sensitiveSubstrings.some((s) => lower.includes(s))
        ) {
          parsed.query[key] = '[REDACTED]';
          modified = true;
        }
      }
      if (modified) {
        delete (parsed as any).search;
        return url.format(parsed);
      }
      return urlString;
    } catch {
      return urlString;
    }
  }
}
