import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import path from 'node:path';

export interface KycStorageReferenceResult {
  isolatedEncryptedStorageRef: string;
  storageMode: 'sandbox_isolated' | 'fxbo_encrypted';
  createdAtIso: string;
}

/**
 * Isolated Compliance Boundary:
 * Stores ONLY opaque encrypted reference tokens pointing to an external vault or FXBackOffice KMS vault.
 * Raw KYC identity documents, passports, selfies, or IBAN payloads NEVER enter Academy DB.
 */
export interface KycStorageAdapter {
  readonly mode: 'sandbox_isolated' | 'fxbo_encrypted';

  issueOpaqueStorageRef(userId: string): Promise<KycStorageReferenceResult>;
}

export const KYC_STORAGE_ADAPTER = Symbol('KYC_STORAGE_ADAPTER');

@Injectable()
export class IsolatedKycStorageAdapter implements KycStorageAdapter {
  constructor(
    readonly mode: 'sandbox_isolated' | 'fxbo_encrypted',
    private readonly privatePrefix: string,
  ) {}

  async issueOpaqueStorageRef(userId: string): Promise<KycStorageReferenceResult> {
    const safePrefix = path.posix
      .normalize(this.privatePrefix.replace(/\\/g, '/'))
      .replace(/^\/+/, '');
    if (!safePrefix || safePrefix.includes('..')) {
      throw new Error('KYC_PRIVATE_PREFIX is invalid.');
    }

    const token = randomUUID();
    return {
      isolatedEncryptedStorageRef: `${safePrefix}/${userId}/${token}.enc`,
      storageMode: this.mode,
      createdAtIso: new Date().toISOString(),
    };
  }
}
