import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SecuritySeverity } from '@prisma/client';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import { AuditLogService } from '../audit/audit-log.service';
import { CryptoService } from '../crypto/crypto.service';
import type { AuthenticatedUser } from '../../modules/auth/interfaces/auth-user.interface';

export const AUDIT_ACTION_KEY = 'audit_action_metadata';

export interface AuditActionMeta {
  action: string;
  entityType: string;
  entityIdParam?: string;
  severity?: SecuritySeverity;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly auditLog: AuditLogService,
    private readonly crypto: CryptoService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.getAllAndOverride<AuditActionMeta | undefined>(
      AUDIT_ACTION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!meta) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<
      Request & { user?: AuthenticatedUser; requestId?: string }
    >();

    return next.handle().pipe(
      tap(() => {
        const entityId = meta.entityIdParam
          ? String(request.params?.[meta.entityIdParam] ?? '')
          : undefined;
        const body = request.body as Record<string, unknown> | undefined;
        const reason = typeof body?.reason === 'string' ? body.reason : undefined;

        void this.auditLog.record({
          actorId: request.user?.userId ?? null,
          actorRoleCode: request.user?.roleCode ?? null,
          action: meta.action,
          entityType: meta.entityType,
          entityId: entityId || null,
          severity: meta.severity ?? SecuritySeverity.MEDIUM,
          reason: reason ?? null,
          metadata: {
            method: request.method,
            path: request.route?.path ?? request.url,
            bodyKeys: body ? Object.keys(body) : [],
          },
          ipHash: this.crypto.hashContext(request.ip),
          userAgentHash: this.crypto.hashContext(request.headers['user-agent']),
          requestId: request.requestId ?? null,
        });
      }),
    );
  }
}
