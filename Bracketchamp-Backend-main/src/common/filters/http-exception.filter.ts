import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import * as url from 'url';
import { RequestContext } from '../logger/request-context';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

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

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse =
      exception instanceof HttpException
        ? exception.getResponse()
        : null;

    let message = 'Internal server error';
    let errors: any = null;

    if (exceptionResponse) {
      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object') {
        const resObj = exceptionResponse as any;
        message = resObj.message || message;
        errors = resObj.error || null;
        if (Array.isArray(resObj.message)) {
          message = 'Validation failed';
          errors = resObj.message;
        }
      }
    } else if (exception instanceof Error) {
      message = exception.message;
    }

    const correlationId = request['correlationId'] || RequestContext.getCorrelationId();
    const userId = (request as any).user?.id || 'anonymous';
    const sanitizedPath = this.sanitizeUrl(request.url);

    const logMessage = `${request.method} ${sanitizedPath} failed with status ${status}: ${message} [User: ${userId}] [CID: ${correlationId}]`;

    if (status >= 500) {
      this.logger.error(
        `${logMessage}${exception instanceof Error ? `\n${exception.stack}` : `\n${JSON.stringify(exception)}`}`,
      );
      if (!(exception instanceof HttpException)) {
        message = 'Internal server error';
        errors = null;
      }
    } else {
      this.logger.warn(logMessage);
    }

    const errorResponse = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: sanitizedPath,
      method: request.method,
      message,
      ...(correlationId && { correlationId }),
      ...(errors && { errors }),
    };

    response.status(status).json(errorResponse);
  }
}
