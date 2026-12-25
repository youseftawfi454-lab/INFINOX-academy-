export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerSnapshot {
  state: CircuitBreakerState;
  failureCount: number;
  consecutiveSuccesses: number;
  failureThreshold: number;
  cooldownMs: number;
  totalTrips: number;
  lastFailureAtIso: string | null;
  nextAttemptAtIso: string | null;
}

export const FXBO_REST_CIRCUIT_BREAKER = Symbol('FXBO_REST_CIRCUIT_BREAKER');
export const FXBO_CLIENT_CIRCUIT_BREAKER = Symbol('FXBO_CLIENT_CIRCUIT_BREAKER');

export class FxboCircuitOpenError extends Error {
  constructor(readonly nextAttemptAtIso: string) {
    super('FXBO_CIRCUIT_OPEN');
    this.name = 'FxboCircuitOpenError';
  }
}

export class FxboCircuitBreaker {
  private state: CircuitBreakerState = 'CLOSED';
  private failureCount = 0;
  private consecutiveSuccesses = 0;
  private totalTrips = 0;
  private lastFailureAt: number | null = null;
  private openedAt: number | null = null;

  constructor(
    private readonly failureThreshold = 5,
    private readonly cooldownMs = 30_000,
    private readonly halfOpenSuccessThreshold = 2,
  ) {}

  getSnapshot(): CircuitBreakerSnapshot {
    const nextAttemptMs =
      this.state === 'OPEN' && this.openedAt !== null ? this.openedAt + this.cooldownMs : null;

    return {
      state: this.state,
      failureCount: this.failureCount,
      consecutiveSuccesses: this.consecutiveSuccesses,
      failureThreshold: this.failureThreshold,
      cooldownMs: this.cooldownMs,
      totalTrips: this.totalTrips,
      lastFailureAtIso: this.lastFailureAt ? new Date(this.lastFailureAt).toISOString() : null,
      nextAttemptAtIso: nextAttemptMs ? new Date(nextAttemptMs).toISOString() : null,
    };
  }

  private transitionIfCooldownElapsed(now: number): void {
    if (this.state === 'OPEN' && this.openedAt !== null && now - this.openedAt >= this.cooldownMs) {
      this.state = 'HALF_OPEN';
      this.consecutiveSuccesses = 0;
    }
  }

  async execute<T>(operation: () => Promise<T>): Promise<T> {
    const now = Date.now();
    this.transitionIfCooldownElapsed(now);

    if (this.state === 'OPEN') {
      const nextAttemptAtIso = new Date((this.openedAt ?? now) + this.cooldownMs).toISOString();
      throw new FxboCircuitOpenError(nextAttemptAtIso);
    }

    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  private onSuccess(): void {
    if (this.state === 'HALF_OPEN') {
      this.consecutiveSuccesses += 1;
      if (this.consecutiveSuccesses >= this.halfOpenSuccessThreshold) {
        this.reset();
      }
      return;
    }
    this.failureCount = 0;
  }

  private onFailure(): void {
    this.lastFailureAt = Date.now();
    this.failureCount += 1;
    this.consecutiveSuccesses = 0;

    if (this.state === 'HALF_OPEN' || this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
      this.openedAt = this.lastFailureAt;
      this.totalTrips += 1;
    }
  }

  reset(): void {
    this.state = 'CLOSED';
    this.failureCount = 0;
    this.consecutiveSuccesses = 0;
    this.openedAt = null;
  }
}
