import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AppException } from '../exceptions/app.exception';
import { PinoLoggerService } from '../logger/pino-logger.service';

interface ProblemDetailsBody {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  code: string;
  requestId?: string;
  timestamp: string;
  invalidParams?: Array<{ name: string; reason: string }>;
  stack?: string;
}

@Catch()
export class Rfc7807ExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const response = ctx.getResponse<Response>();
    const hideSensitiveDetails =
      process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let title = 'Internal Server Error';
    let detail = 'An unexpected error occurred. Please try again later.';
    let type = 'https://academy.infinox.com/problems/internal_server_error';
    let invalidParams: Array<{ name: string; reason: string }> | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      title = exception.title;
      detail = exception.detail;
      type = exception.type;
      invalidParams = exception.invalidParams;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const rawResponse = exception.getResponse();
      title = exception.name.replace(/Exception$/, '').replace(/([A-Z])/g, ' $1').trim() || 'Request Error';
      code = this.statusToDefaultCode(status);
      type = `https://academy.infinox.com/problems/${code.toLowerCase()}`;

      if (typeof rawResponse === 'string') {
        detail = rawResponse;
      } else if (typeof rawResponse === 'object' && rawResponse !== null) {
        const obj = rawResponse as Record<string, unknown>;
        if (Array.isArray(obj.message)) {
          detail = 'Request validation failed.';
          code = 'VALIDATION_ERROR';
          type = 'https://academy.infinox.com/problems/validation_error';
          invalidParams = obj.message.map((msg) => ({
            name: 'body',
            reason: String(msg),
          }));
        } else if (typeof obj.message === 'string') {
          detail = obj.message;
        }
        if (typeof obj.code === 'string') {
          code = obj.code;
        }
      }
    }

    const sanitizedPath = (request.originalUrl || request.url || '').split('?')[0];

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        {
          event: 'unhandled_exception',
          code,
          status,
          path: sanitizedPath,
          method: request.method,
          requestId: request.requestId,
          errMessage: exception instanceof Error ? exception.message : String(exception),
        },
        exception instanceof Error ? exception.stack : undefined,
        'Rfc7807ExceptionFilter',
      );
    }

    const body: ProblemDetailsBody = {
      type,
      title,
      status,
      detail: hideSensitiveDetails && status >= 500 ? 'An unexpected server error occurred.' : detail,
      instance: sanitizedPath,
      code,
      requestId: request.requestId,
      timestamp: new Date().toISOString(),
      ...(invalidParams ? { invalidParams } : {}),
      ...(!hideSensitiveDetails && exception instanceof Error && status >= 500
        ? { stack: exception.stack }
        : {}),
    };

    response
      .status(status)
      .setHeader('Content-Type', 'application/problem+json; charset=utf-8')
      .json(body);
  }

  private statusToDefaultCode(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'BAD_REQUEST';
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMITED';
      default:
        return 'HTTP_ERROR';
    }
  }
}
