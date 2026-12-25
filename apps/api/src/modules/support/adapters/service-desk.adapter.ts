import { HttpStatus, Injectable } from '@nestjs/common';
import { PortalType, TicketPriority } from '@prisma/client';
import { AppException } from '../../../common/exceptions/app.exception';

export interface ServiceDeskCreateTicketInput {
  ticketNumber: string;
  portalType: PortalType;
  category: string;
  priority: TicketPriority;
  subject: string;
  requesterAcademyId: string;
  fxboClientId?: string | null;
}

export interface ServiceDeskSyncResult {
  synced: boolean;
  externalServiceDeskRef: string | null;
  mode: 'internal_only' | 'fxbo_sync';
}

export interface ServiceDeskAdapter {
  readonly mode: 'internal_only' | 'fxbo_sync';
  notifyTicketCreated(input: ServiceDeskCreateTicketInput): Promise<ServiceDeskSyncResult>;
}

export const SERVICE_DESK_ADAPTER = Symbol('SERVICE_DESK_ADAPTER');

@Injectable()
export class InternalOnlyServiceDeskAdapter implements ServiceDeskAdapter {
  readonly mode = 'internal_only' as const;

  async notifyTicketCreated(_input: ServiceDeskCreateTicketInput): Promise<ServiceDeskSyncResult> {
    return {
      synced: true,
      externalServiceDeskRef: null,
      mode: this.mode,
    };
  }
}

/**
 * FXBackOffice Service Desk adapter skeleton.
 * Follows the strict Adapter Pattern: never invents undocumented FXBO endpoints.
 * When `FXBO_SERVICE_DESK_MODE=fxbo_sync`, syncs through configured path/URL or fails safely without breaking local ticketing.
 */
@Injectable()
export class FxboSyncServiceDeskAdapter implements ServiceDeskAdapter {
  readonly mode = 'fxbo_sync' as const;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly ticketSyncPath: string,
    private readonly timeoutMs: number,
  ) {}

  async notifyTicketCreated(input: ServiceDeskCreateTicketInput): Promise<ServiceDeskSyncResult> {
    if (!this.baseUrl || !this.ticketSyncPath) {
      throw new AppException({
        code: 'SERVICE_DESK_PATH_NOT_CONFIGURED',
        title: 'Service Desk Integration Not Configured',
        detail:
          'FXBO Service Desk sync requires explicit base URL and documented path configuration.',
        status: HttpStatus.SERVICE_UNAVAILABLE,
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const url = new URL(this.ticketSyncPath, this.baseUrl).toString();
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          ticketNumber: input.ticketNumber,
          portalType: input.portalType,
          category: input.category,
          priority: input.priority,
          subject: input.subject,
          requesterAcademyId: input.requesterAcademyId,
          fxboClientId: input.fxboClientId ?? null,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        return {
          synced: false,
          externalServiceDeskRef: null,
          mode: this.mode,
        };
      }

      const data = (await response.json()) as { externalRef?: string; ticketRef?: string };
      return {
        synced: true,
        externalServiceDeskRef: data.externalRef ?? data.ticketRef ?? null,
        mode: this.mode,
      };
    } catch {
      return {
        synced: false,
        externalServiceDeskRef: null,
        mode: this.mode,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
