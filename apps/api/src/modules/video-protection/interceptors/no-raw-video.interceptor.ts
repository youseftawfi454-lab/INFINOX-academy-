import {
  CallHandler,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  NestInterceptor,
} from '@nestjs/common';
import { map, Observable } from 'rxjs';

const FORBIDDEN_URL_REGEX = /(https?:\/\/[^\s"'<>]+\.(mp4|mov|mkv|avi|wmv|flv)(\?[^\s"'<>]*)?)/i;
const FORBIDDEN_KEYS = new Set([
  'mp4url',
  'rawvideourl',
  'downloadurl',
  'decryptionkey',
  'permanentkey',
  'drmkeyhex',
  'mastersecret',
]);

export function assertResponseFreeOfRawVideo(payload: unknown, depth = 0): void {
  if (depth > 8 || payload === null || payload === undefined) return;
  if (typeof payload === 'string') {
    if (FORBIDDEN_URL_REGEX.test(payload)) {
      throw new InternalServerErrorException(
        'Blocked response: raw downloadable video link detected by security guard.',
      );
    }
    return;
  }
  if (Array.isArray(payload)) {
    for (const item of payload) {
      assertResponseFreeOfRawVideo(item, depth + 1);
    }
    return;
  }
  if (typeof payload === 'object') {
    for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key.toLowerCase())) {
        throw new InternalServerErrorException(
          `Blocked response: forbidden field "${key}" detected by video protection guard.`,
        );
      }
      assertResponseFreeOfRawVideo(value, depth + 1);
    }
  }
}

@Injectable()
export class NoRawVideoResponseInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data) => {
        assertResponseFreeOfRawVideo(data);
        return data;
      }),
    );
  }
}
