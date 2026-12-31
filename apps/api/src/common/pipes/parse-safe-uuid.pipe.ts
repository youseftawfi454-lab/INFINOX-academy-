import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';

export const SAFE_UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSafeUuid(value: unknown): value is string {
  return typeof value === 'string' && SAFE_UUID_REGEX.test(value.trim());
}

/**
 * Strict UUID syntax pipe compatible with PostgreSQL `uuid` columns (8-4-4-4-12 hex).
 * Accepts any valid UUID version (e.g. v1, v4, v7, or deterministic imported UUIDs)
 * while strictly rejecting arbitrary strings, academy codes, or malformed identifiers.
 */
@Injectable()
export class ParseSafeUuidPipe implements PipeTransform<string, string> {
  transform(value: string): string {
    if (!isSafeUuid(value)) {
      throw new BadRequestException('Invalid UUID format');
    }
    return value.trim().toLowerCase();
  }
}
