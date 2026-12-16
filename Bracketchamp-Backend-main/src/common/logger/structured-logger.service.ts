import { Injectable, LoggerService } from '@nestjs/common';
import { RequestContext } from './request-context';

@Injectable()
export class StructuredLoggerService implements LoggerService {
  private serializeMessage(message: any): string {
    if (message instanceof Error) {
      return message.message || message.name || String(message);
    }
    if (typeof message === 'object' && message !== null) {
      if (typeof message.message === 'string') {
        return message.message;
      }
      try {
        return JSON.stringify(message);
      } catch {
        return String(message);
      }
    }
    return String(message);
  }

  private formatMessage(level: string, message: any, context?: string, error?: any) {
    const contextStore = RequestContext.get();
    const correlationId = contextStore?.correlationId;
    const userId = contextStore?.userId;

    const formattedMessage = this.serializeMessage(message);

    const logEntry: Record<string, any> = {
      timestamp: new Date().toISOString(),
      level,
      context: context || 'Application',
      message: formattedMessage,
      ...(correlationId && { correlationId }),
      ...(userId && { userId }),
    };

    if (error) {
      const errObj = error.error || error;
      const errMessage =
        typeof error.message === 'string'
          ? error.message
          : errObj instanceof Error
            ? errObj.message
            : typeof errObj?.message === 'string'
              ? errObj.message
              : this.serializeMessage(error.message || errObj || error);

      const errStack =
        error.stack ||
        (errObj instanceof Error ? errObj.stack : undefined) ||
        (message instanceof Error ? message.stack : undefined);

      logEntry.error = {
        message: errMessage,
        stack: errStack,
      };
    }

    if (process.env.NODE_ENV === 'production') {
      return JSON.stringify(logEntry);
    } else {
      const cidStr = correlationId ? ` [CID: ${correlationId}]` : '';
      const uidStr = userId ? ` [UID: ${userId}]` : '';
      const ctxStr = context ? ` [${context}]` : '';
      const errStr = error && logEntry.error?.stack ? `\n${logEntry.error.stack}` : '';
      return `[${logEntry.timestamp}] ${level.toUpperCase()}${ctxStr}${cidStr}${uidStr}: ${logEntry.message}${errStr}`;
    }
  }

  log(message: any, context?: string) {
    console.log(this.formatMessage('info', message, context));
  }

  error(message: any, stack?: string, context?: string) {
    let resolvedStack = stack;
    let resolvedContext = context;
    if (typeof stack === 'string' && context === undefined && !stack.includes('\n') && !stack.includes('at ')) {
      resolvedContext = stack;
      resolvedStack = undefined;
    }

    const errStack = resolvedStack || (message instanceof Error ? message.stack : undefined);
    const errMessage =
      message instanceof Error
        ? message.message
        : typeof message === 'object' && typeof message?.message === 'string'
          ? message.message
          : this.serializeMessage(message);

    console.error(
      this.formatMessage('error', message, resolvedContext, {
        message: errMessage,
        stack: errStack,
      }),
    );
  }

  warn(message: any, context?: string) {
    console.warn(this.formatMessage('warn', message, context));
  }

  debug(message: any, context?: string) {
    console.debug(this.formatMessage('debug', message, context));
  }

  verbose(message: any, context?: string) {
    console.log(this.formatMessage('verbose', message, context));
  }
}
