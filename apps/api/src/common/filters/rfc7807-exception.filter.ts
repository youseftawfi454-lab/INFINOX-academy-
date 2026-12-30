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

interface FieldErrorItem {
  field: string;
  code: string;
  message: string;
}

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
  fieldErrors?: FieldErrorItem[];
  stack?: string;
}

const SENSITIVE_FIELD_REGEX =
  /password|token|secret|authorization|cookie|totp|mfa|recovery|apikey|signature|iban|bank|kyc/i;

export function inferValidationField(rawMessage: string): string {
  const trimmed = String(rawMessage || '').trim();
  const propertyMatch = trimmed.match(/^property\s+([a-zA-Z0-9_.\[\]]+)\s+should\s+not\s+exist/i);
  if (propertyMatch?.[1]) return propertyMatch[1];

  const nestedMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9_.\[\]]{0,60})\s+(?:must|should|is|cannot|has|was|needs|requires|exceeds)/i);
  if (nestedMatch?.[1]) return nestedMatch[1];

  const emailMatch = trimmed.match(/\bemail\b/i);
  if (emailMatch) return 'email';
  const passwordMatch = trimmed.match(/\bpassword\b/i);
  if (passwordMatch) return 'password';
  const slugMatch = trimmed.match(/\bslug\b/i);
  if (slugMatch) return 'slug';

  return 'body';
}

export function inferValidationCode(rawMessage: string): string {
  const msg = String(rawMessage || '').toLowerCase();
  if (msg.includes('should not exist')) return 'UNEXPECTED_FIELD';
  if (msg.includes('must be an email') || msg.includes('valid email')) return 'INVALID_EMAIL';
  if (msg.includes('must be a uuid')) return 'INVALID_UUID';
  if (msg.includes('must be longer than or equal to')) return 'MIN_LENGTH';
  if (msg.includes('must be shorter than or equal to')) return 'MAX_LENGTH';
  if (msg.includes('must be one of the following values') || msg.includes('must be a valid enum')) return 'INVALID_ENUM';
  if (msg.includes('should not be empty')) return 'REQUIRED';
  if (msg.includes('must be a string')) return 'INVALID_STRING';
  if (msg.includes('must be an integer') || msg.includes('must be a number')) return 'INVALID_NUMBER';
  if (msg.includes('must be a boolean')) return 'INVALID_BOOLEAN';
  if (msg.includes('must be an array')) return 'INVALID_ARRAY';
  if (msg.includes('lowercase kebab-case')) return 'INVALID_SLUG';
  if (msg.includes('uppercase, lowercase')) return 'WEAK_PASSWORD';
  if (msg.includes('must match')) return 'PATTERN_MISMATCH';
  return 'INVALID_VALUE';
}

export function redactValidationMessage(field: string, rawMessage: string): string {
  if (SENSITIVE_FIELD_REGEX.test(field)) {
    return `${field} failed validation rules.`;
  }
  return String(rawMessage || '')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .slice(0, 240);
}

export function extractValidationFieldErrors(messages: unknown[]): {
  invalidParams: Array<{ name: string; reason: string }>;
  fieldErrors: FieldErrorItem[];
} {
  const invalidParams: Array<{ name: string; reason: string }> = [];
  const fieldErrors: FieldErrorItem[] = [];

  for (const raw of messages) {
    const rawStr = String(raw ?? '').trim();
    if (!rawStr) continue;
    const field = inferValidationField(rawStr);
    const code = inferValidationCode(rawStr);
    const safeMessage = redactValidationMessage(field, rawStr);
    invalidParams.push({ name: field, reason: safeMessage });
    fieldErrors.push({ field, code, message: safeMessage });
  }

  return { invalidParams, fieldErrors };
}

@Catch()
export class Rfc7807ExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLoggerService) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const response = ctx.getResponse<Response>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let title = 'Internal Server Error';
    let detail = 'An unexpected error occurred. Please try again later.';
    let type = 'https://academy.infinox.com/problems/internal_server_error';
    let invalidParams: Array<{ name: string; reason: string }> | undefined;
    let fieldErrors: FieldErrorItem[] | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      title = exception.title;
      detail = exception.detail;
      type = exception.type;
      invalidParams = exception.invalidParams;
      if (invalidParams && invalidParams.length > 0) {
        fieldErrors = invalidParams.map((item) => ({
          field: item.name,
          code: inferValidationCode(item.reason),
          message: redactValidationMessage(item.name, item.reason),
        }));
      }
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const rawResponse = exception.getResponse();
      title =
        exception.name.replace(/Exception$/, '').replace(/([A-Z])/g, ' $1').trim() ||
        'Request Error';
      code = this.statusToDefaultCode(status);
      type = `https://academy.infinox.com/problems/${code.toLowerCase()}`;

      if (typeof rawResponse === 'string') {
        detail = rawResponse;
      } else if (typeof rawResponse === 'object' && rawResponse !== null) {
        const obj = rawResponse as Record<string, unknown>;
        if (Array.isArray(obj.message)) {
          const extracted = extractValidationFieldErrors(obj.message);
          invalidParams = extracted.invalidParams;
          fieldErrors = extracted.fieldErrors;
          code = 'VALIDATION_ERROR';
          type = 'https://academy.infinox.com/problems/validation_error';
          detail =
            fieldErrors.length > 0
              ? `Validation failed for fields: ${Array.from(new Set(fieldErrors.map((f) => f.field))).join(', ')}.`
              : 'Request validation failed.';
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
    } else if (status === HttpStatus.BAD_REQUEST) {
      this.logger.warn(
        {
          event: 'request_validation_failed',
          code,
          status,
          path: sanitizedPath,
          method: request.method,
          requestId: request.requestId,
          failedFields: fieldErrors
            ? fieldErrors.map((f) => ({ field: f.field, code: f.code }))
            : [],
          reason: this.sanitizeClientDetail(detail),
        },
        'Rfc7807ExceptionFilter',
      );
    }

    const clientDetail =
      status >= HttpStatus.INTERNAL_SERVER_ERROR
        ? 'An unexpected server error occurred. Please try again later.'
        : this.sanitizeClientDetail(detail);

    const body: ProblemDetailsBody = {
      type,
      title:
        status >= HttpStatus.INTERNAL_SERVER_ERROR
          ? 'Server Error'
          : title,
      status,
      detail: clientDetail,
      instance: sanitizedPath,
      code,
      requestId: request.requestId,
      timestamp: new Date().toISOString(),
      ...(invalidParams && invalidParams.length > 0 ? { invalidParams } : {}),
      ...(fieldErrors && fieldErrors.length > 0 ? { fieldErrors } : {}),
    };

    response
      .status(status)
      .setHeader('Content-Type', 'application/problem+json; charset=utf-8')
      .json(body);
  }

  private sanitizeClientDetail(detail: string): string {
    if (!detail) return 'Request could not be completed.';
    // Never expose local filesystem paths, Prisma errors, or raw stack traces to clients.
    if (
      /\/home\/|\/var\/|\/app\/|\/usr\/|\/opt\/|prisma|postgres|pg_|constraint|sqlstate|select\s+.*from|stack|econnrefused|enoent/i.test(
        detail,
      )
    ) {
      return 'Request could not be completed at this time. Please try again.';
    }
    return detail;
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
