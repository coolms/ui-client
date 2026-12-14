import type { MonotonicClock, RefreshOutcome, RefreshTransport, Revocation, RevocationOutcome, TokenGrant, TokenStore } from './ports.js';

export class FakeClock implements MonotonicClock {
  private time = 1_000;

  now(): number {
    return this.time;
  }

  advance(ms: number): void {
    this.time += ms;
  }
}

export class MemoryStore implements TokenStore {
  value: string | null;
  failSave = false;
  failClear = false;
  saves: string[] = [];
  clears = 0;

  constructor(initial: string | null = null) {
    this.value = initial;
  }

  async load(): Promise<string | null> {
    return this.value;
  }

  async save(refreshToken: string): Promise<void> {
    if (this.failSave) {
      throw new Error('keystore unavailable');
    }
    this.saves.push(refreshToken);
    this.value = refreshToken;
  }

  async clear(): Promise<void> {
    this.clears += 1;
    if (this.failClear) {
      throw new Error('keystore unavailable');
    }
    this.value = null;
  }
}

interface Pending {
  readonly refreshToken: string;
  resolve(outcome: RefreshOutcome): void;
  reject(error: unknown): void;
}

/** A transport whose answers the test gives by hand, so concurrency is deterministic. */
export class ManualTransport implements RefreshTransport {
  readonly received: string[] = [];
  private readonly pending: Pending[] = [];

  refresh(refreshToken: string): Promise<RefreshOutcome> {
    this.received.push(refreshToken);
    return new Promise((resolve, reject) => {
      this.pending.push({ refreshToken, resolve, reject });
    });
  }

  get waiting(): number {
    return this.pending.length;
  }

  answer(outcome: RefreshOutcome): void {
    const next = this.pending.shift();
    if (next === undefined) {
      throw new Error('no refresh is waiting');
    }
    next.resolve(outcome);
  }

  fail(error: unknown): void {
    const next = this.pending.shift();
    if (next === undefined) {
      throw new Error('no refresh is waiting');
    }
    next.reject(error);
  }
}

export class RecordingRevocation implements Revocation {
  readonly revoked: { accessToken: string | null; refreshToken: string }[] = [];
  outcome: RevocationOutcome = { kind: 'revoked' };
  throwError: unknown = null;

  async revoke(tokens: { readonly accessToken: string | null; readonly refreshToken: string }): Promise<RevocationOutcome> {
    this.revoked.push({ ...tokens });
    if (this.throwError !== null) {
      throw this.throwError;
    }
    return this.outcome;
  }
}

let serial = 0;

/** A grant with opaque 64-hex tokens, as the server issues them. */
export function grant(lifetimeMs = 900_000, tag = 'a'): TokenGrant {
  serial += 1;
  const hex = (prefix: string) => (prefix + tag + String(serial)).padEnd(64, '0').replace(/[^0-9a-f]/g, 'f').slice(0, 64);
  return { accessToken: hex('ac'), refreshToken: hex('ef'), lifetimeMs };
}

/** Lets pending promise callbacks run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) {
    await Promise.resolve();
  }
}
