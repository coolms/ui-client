import { PasswordChangeRequiredError, RateLimitedError, ServerUnavailableError, SessionEndedError, type SessionEndReason } from './errors.js';
import type { MonotonicClock, RefreshOutcome, RefreshTransport, Revocation, RevocationOutcome, SharedGrant, TokenGrant, TokenStore } from './ports.js';

// The platform's timers (every runtime this runs in has them; the package names no platform's types).
declare function setTimeout(handler: () => void, ms?: number): unknown;
declare function clearTimeout(id: unknown): void;

export type SessionState =
  | { readonly status: 'starting' }
  | { readonly status: 'signed-in' }
  | { readonly status: 'signed-out'; readonly reason: SessionEndReason };

/**
 * What a session tells its listeners. New event types may be added in a minor change: test each one by `type` and
 * `operation`, and never take an event as one type because it is not the others.
 */
export type SessionEvent =
  | { readonly type: 'state'; readonly state: SessionState }
  /**
   * The token store failed. `save`: the session holds in memory but will not survive a restart. `clear`: the session
   * ended here, but the store may still hold its refresh token.
   */
  | { readonly type: 'persist-failed'; readonly operation: 'save' | 'clear'; readonly error: unknown }
  /** A save succeeded after one had failed: the session will survive a restart again. */
  | { readonly type: 'persisted' }
  /**
   * Under a refresh lock, the store held a token other than this session's, and the refresh just made used it: another
   * session rotated the sign-in, or signed in anew, perhaps as another account. A grant does not name its account, so
   * the application reads who is signed in again.
   */
  | { readonly type: 'adopted-stored-token' }
  /**
   * A call was refused until the account changes its password: the server's sentence and the declared form that changes
   * it. The session stays signed in; the application shows that form, and once the change succeeds the same tokens work.
   */
  | { readonly type: 'password-change-required'; readonly detail: string | null; readonly form: string | null };

export interface SessionOptions {
  readonly serverId: string;
  readonly transport: RefreshTransport;
  readonly store: TokenStore;
  readonly clock: MonotonicClock;
  readonly revocation: Revocation;
  /** Refresh this long before the stated expiry; at most half the lifetime. Default 60 000. */
  readonly refreshMarginMs?: number;
  /** Pause after a 429 that carries no Retry-After. Default 60 000. */
  readonly defaultRetryAfterMs?: number;
  /** Timers: runs `run` once after `ms`, and the returned function cancels it. Default setTimeout. */
  readonly schedule?: (run: () => void, ms: number) => () => void;
  /** Whether a refresh that threw may not be tried again: sending it again cannot mend it. Default none. */
  readonly finalError?: (error: unknown) => boolean;
  /**
   * Where several sessions share one store (a browser's tabs over one origin's storage), the lock every refresh holds.
   * Under it the stored token is read again first, so a token another holder rotated is not sent again as a replay.
   * Default none: this session alone uses its store.
   */
  readonly refreshLock?: RefreshLock;
  /**
   * With a refresh lock and a store that shares the pair, a clock every holder of the store reads alike (in a browser,
   * the wall clock: each tab's monotonic clock starts at its own page). The pair is then shared: a start, or a refresh
   * under the lock, takes a pair another holder stored while its access token is still valid, without a request.
   * The device clock is compared only with times written on it, never with the server's.
   */
  readonly sharedClock?: MonotonicClock;
}

/** Runs one task at a time across every session that shares a store, `task` once the others' have finished. */
export interface RefreshLock {
  run<T>(task: () => Promise<T>): Promise<T>;
}

/**
 * After a refresh gets no usable answer (no response, a timeout, a status it does not know), the
 * waits before it is tried again. The server rotates the refresh token as it answers, and takes the
 * retired token presented again within 60 seconds, before its successor is used, answering with the
 * same pair. So every retry starts inside that window, however long each attempt takes: attempts
 * start at 0 and, at the latest, 11, 25 and 45 seconds.
 */
export const REFRESH_RETRY_MS = [1_000, 4_000, 10_000] as const;

/** After the waits of REFRESH_RETRY_MS, a refresh with no usable answer is tried again this often, for as long as it takes. */
export const REFRESH_LATER_MS = 30_000;

/**
 * After the server answers a refresh with a 5xx and no Retry-After, the waits before it is tried again; the last one
 * repeats for as long as it takes. A 5xx never ends the session.
 */
export const UNAVAILABLE_RETRY_MS = [1_000, 2_000, 4_000, 8_000, 16_000, 30_000] as const;

/** The longest a Retry-After on a 5xx is waited out before the refresh is tried again. */
export const UNAVAILABLE_WAIT_MAX_MS = 120_000;

/** How long one refresh request may take before it counts as lost. */
export const REFRESH_TIMEOUT_MS = 10_000;

/** A refresh request that took longer than REFRESH_TIMEOUT_MS. */
export class RefreshTimeoutError extends Error {
  constructor() {
    super(`the refresh got no answer within ${String(REFRESH_TIMEOUT_MS / 1000)} s`);
    this.name = 'RefreshTimeoutError';
  }
}

/** The platform's timers; every JavaScript host the app runs on has them. */
const timers = globalThis as unknown as { setTimeout(run: () => void, ms: number): unknown; clearTimeout(timer: unknown): void };

const timerSchedule = (run: () => void, ms: number): (() => void) => {
  const timer = timers.setTimeout(run, ms);
  return () => timers.clearTimeout(timer);
};

/**
 * The result of one authorized call: `unauthorized` when the server answered 401, `audienceNotGranted` when it refused
 * the account this application, `audienceRequired` when it asked for tokens that name the application,
 * `passwordChangeRequired` when it refused the call until the account changes its password.
 */
export type Authorized<T> =
  | { readonly unauthorized: true }
  | { readonly unauthorized: false; readonly audienceNotGranted: true }
  | { readonly unauthorized: false; readonly audienceRequired: true }
  | { readonly unauthorized: false; readonly passwordChangeRequired: { readonly detail: string | null; readonly form: string | null } }
  | { readonly unauthorized: false; readonly audienceNotGranted?: false; readonly value: T };

interface Tokens {
  accessToken: string | null;
  refreshToken: string;
  /** Monotonic time after which the access token is refreshed before use. */
  refreshAt: number;
}

interface Pause {
  readonly until: number;
  readonly stated: boolean;
}

const DEFAULT_MARGIN_MS = 60_000;
const DEFAULT_RETRY_AFTER_MS = 60_000;

/**
 * One signed-in session with one server.
 *
 * - Expiry is the device's monotonic time of receipt plus the lifetime the server stated;
 *   no server timestamp is compared with the device clock, and tokens are never decoded.
 * - Refresh is single-flight: concurrent callers, and foreground transitions, share one request.
 * - A 403 on refresh ends the session by its type: `confirmation-required`, `audience-not-granted`,
 *   or, for tokens that name no application and for a type this client does not know, `refresh-rejected`, as a 401
 *   does. None is retried.
 * - A call the server refuses because the account is not given this application ends the session
 *   with `audience-not-granted`; one refusing tokens that name no application, with `refresh-rejected`.
 * - A 429 pauses refresh for Retry-After (or the default when absent); calls during the pause
 *   fail with RateLimitedError without a request.
 * - A refresh with no usable answer fails its callers at once, and is tried again by itself after
 *   REFRESH_RETRY_MS, inside the server's window for a retired token, then every REFRESH_LATER_MS; each attempt
 *   counts as lost after REFRESH_TIMEOUT_MS.
 * - A 5xx never ends the session: refresh waits for Retry-After (at most UNAVAILABLE_WAIT_MAX_MS) or the next of
 *   UNAVAILABLE_RETRY_MS, calls meanwhile fail with ServerUnavailableError without a request, and the refresh is tried
 *   again by itself when the wait is over. Only a refusal ends a session: a 401, or a 403 of a type above.
 * - Only the refresh token is persisted; after a restart the first use refreshes.
 */
export class Session {
  readonly serverId: string;

  private readonly transport: RefreshTransport;
  private readonly store: TokenStore;
  private readonly clock: MonotonicClock;
  private readonly revocation: Revocation;
  private readonly marginMs: number;
  private readonly defaultRetryAfterMs: number;
  private readonly schedule: (run: () => void, ms: number) => () => void;
  private readonly finalError: (error: unknown) => boolean;
  private readonly refreshLock: RefreshLock | null;
  /** Stops the store telling this session of changes to the shared pair. */
  private readonly unwatch: () => void;
  /** The clock the holders of a shared pair read alike; null when the pair is not shared. */
  private readonly sharedClock: MonotonicClock | null;

  private state: SessionState = { status: 'starting' };
  private tokens: Tokens | null = null;
  private inflight: Promise<string> | null = null;
  private pause: Pause | null = null;
  private epoch = 0;
  /** The last save failed: the next one that succeeds says so. */
  private saveFailed = false;
  /** Refresh attempts in a row that got no usable answer, and the retry waiting, if any. */
  private lost = 0;
  /** Refresh attempts in a row the server answered with a 5xx, and until when no refresh is sent. */
  private unavailable = 0;
  private unavailableUntil = Number.NEGATIVE_INFINITY;
  private cancelRetry: (() => void) | null = null;
  private readonly listeners = new Set<(event: SessionEvent) => void>();

  constructor(options: SessionOptions) {
    this.serverId = options.serverId;
    this.transport = options.transport;
    this.store = options.store;
    this.clock = options.clock;
    this.revocation = options.revocation;
    this.marginMs = options.refreshMarginMs ?? DEFAULT_MARGIN_MS;
    this.defaultRetryAfterMs = options.defaultRetryAfterMs ?? DEFAULT_RETRY_AFTER_MS;
    this.schedule = options.schedule ?? timerSchedule;
    this.finalError = options.finalError ?? (() => false);
    this.refreshLock = options.refreshLock ?? null;
    const sharesPair = options.refreshLock !== undefined && options.store.loadShared !== undefined && options.store.saveShared !== undefined;
    this.sharedClock = sharesPair ? (options.sharedClock ?? null) : null;
    const watch = this.sharedClock !== null ? options.store.watchShared?.(() => void this.sharedChanged()) : undefined;
    this.unwatch = watch ?? (() => undefined);
  }

  /** This session is let go of (replaced, or its server removed): it stops listening to its store. */
  dispose(): void {
    this.unwatch();
  }

  status(): SessionState {
    return this.state;
  }

  subscribe(listener: (event: SessionEvent) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Restores a stored session: signed in without an access token, so the first use refreshes; or, where the pair is
   * shared, with the stored access token while it is valid, so that opening a tab does not revoke the others' token.
   */
  async start(): Promise<SessionState> {
    const pair = await this.sharedPair();
    if (pair !== null) {
      this.tokens = this.held(pair);
      this.setState({ status: 'signed-in' });
      return this.state;
    }
    const stored = await this.store.load();
    if (stored) {
      this.tokens = { accessToken: null, refreshToken: stored, refreshAt: Number.NEGATIVE_INFINITY };
      this.setState({ status: 'signed-in' });
    } else {
      this.setState({ status: 'signed-out', reason: 'no-stored-session' });
    }
    return this.state;
  }

  /** Starts a session from a grant received just now, e.g. from sign-in. */
  async begin(grant: TokenGrant): Promise<void> {
    this.epoch += 1;
    this.inflight = null;
    this.pause = null;
    this.stopRetrying();
    this.accept(grant);
    await this.persist(grant);
  }

  /** A valid access token, refreshing first when it is missing or due. */
  async accessToken(): Promise<string> {
    const tokens = this.requireTokens();
    if (tokens.accessToken !== null && this.clock.now() < tokens.refreshAt) {
      return tokens.accessToken;
    }
    return this.refresh();
  }

  /** Refreshes now, or joins the refresh already in flight. */
  refresh(): Promise<string> {
    if (this.inflight) {
      return this.inflight;
    }
    let tokens: Tokens;
    try {
      tokens = this.requireTokens();
    } catch (error) {
      return Promise.reject(error);
    }
    const now = this.clock.now();
    if (this.pause !== null && now < this.pause.until) {
      return Promise.reject(new RateLimitedError(this.pause.until - now, this.pause.stated));
    }
    if (now < this.unavailableUntil) {
      return Promise.reject(new ServerUnavailableError(this.unavailableUntil - now));
    }
    const epoch = this.epoch;
    this.cancelRetry?.();
    this.cancelRetry = null;
    const flight = this.performRefresh(epoch, tokens.refreshToken)
      .then(
        (accessToken) => {
          this.lost = 0;
          this.unavailable = 0;
          return accessToken;
        },
        (error: unknown) => {
          this.retryLater(epoch, error);
          throw error;
        },
      )
      .finally(() => {
        if (this.inflight === flight) {
          this.inflight = null;
        }
      });
    this.inflight = flight;
    return flight;
  }

  private stopRetrying(): void {
    this.cancelRetry?.();
    this.cancelRetry = null;
    this.lost = 0;
    this.unavailable = 0;
    this.unavailableUntil = Number.NEGATIVE_INFINITY;
  }

  /**
   * A refresh the server could not serve is tried again by itself, for as long as the session holds its tokens: after a
   * 5xx, once its wait is over; with no usable answer, inside the server's window for a retired token first, then every
   * REFRESH_LATER_MS. Only an answer ends the retries: a grant, a refusal, or a pause asked for.
   */
  private retryLater(epoch: number, error: unknown): void {
    const answered = error instanceof SessionEndedError || error instanceof RateLimitedError;
    if (answered || this.finalError(error) || epoch !== this.epoch) {
      this.lost = 0;
      this.unavailable = 0;
      return;
    }
    let wait: number;
    if (error instanceof ServerUnavailableError) {
      wait = error.retryAfterMs;
    } else {
      wait = REFRESH_RETRY_MS[this.lost] ?? REFRESH_LATER_MS;
      this.lost += 1;
    }
    this.cancelRetry = this.schedule(() => {
      this.cancelRetry = null;
      if (epoch === this.epoch && this.inflight === null && this.tokens !== null) this.refresh().catch(() => undefined);
    }, wait);
  }

  /** The transport's answer, or RefreshTimeoutError once REFRESH_TIMEOUT_MS has passed without one. */
  private answerWithin(refreshToken: string): Promise<RefreshOutcome> {
    return new Promise<RefreshOutcome>((resolve, reject) => {
      const cancel = this.schedule(() => reject(new RefreshTimeoutError()), REFRESH_TIMEOUT_MS);
      this.transport.refresh(refreshToken).then(
        (outcome) => {
          cancel();
          resolve(outcome);
        },
        (error: unknown) => {
          cancel();
          reject(error);
        },
      );
    });
  }

  /** Refreshes if the access token is due; joins any refresh in flight. For foreground transitions. */
  async ensureFresh(): Promise<void> {
    await this.accessToken();
  }

  /** Marks an access token the server refused with 401, so the next use refreshes. */
  invalidate(accessToken: string): void {
    if (this.tokens !== null && this.tokens.accessToken === accessToken) {
      this.tokens.accessToken = null;
    }
  }

  /**
   * Runs an authorized call. On 401 it refreshes once and repeats the call; a second 401 ends
   * the session with `access-rejected`. A refusal of this application ends it with `audience-not-granted`; tokens that
   * name no application end it with `refresh-rejected`, a sign-in again and nothing more.
   */
  async run<T>(call: (accessToken: string) => Promise<Authorized<T>>): Promise<T> {
    const first = await this.accessToken();
    const firstResult = await call(first);
    if (!firstResult.unauthorized) {
      return this.unlessRefused(firstResult);
    }
    this.invalidate(first);
    const second = await this.accessToken();
    const secondResult = await call(second);
    if (!secondResult.unauthorized) {
      return this.unlessRefused(secondResult);
    }
    await this.end('access-rejected');
    throw new SessionEndedError('access-rejected');
  }

  private async unlessRefused<T>(result: Exclude<Authorized<T>, { readonly unauthorized: true }>): Promise<T> {
    if ('audienceNotGranted' in result && result.audienceNotGranted === true) {
      await this.end('audience-not-granted');
      throw new SessionEndedError('audience-not-granted');
    }
    if ('audienceRequired' in result) {
      await this.end('refresh-rejected');
      throw new SessionEndedError('refresh-rejected');
    }
    if ('passwordChangeRequired' in result) {
      const { detail, form } = result.passwordChangeRequired;
      this.emit({ type: 'password-change-required', detail, form });
      throw new PasswordChangeRequiredError(detail, form);
    }
    return result.value;
  }

  /**
   * Revokes the session on the server, then clears it locally whatever the answer.
   * Reports `revoked` only when the revocation adapter confirmed it.
   */
  async signOut(): Promise<RevocationOutcome> {
    if (this.tokens !== null && this.inflight === null && (this.tokens.accessToken === null || this.clock.now() >= this.tokens.refreshAt)) {
      // Logout needs a live access token; a session restored from the keystore has none until it refreshes.
      await this.refresh().catch(() => undefined);
    }
    const tokens = this.tokens;
    this.epoch += 1;
    this.inflight = null;
    let outcome: RevocationOutcome;
    if (tokens === null) {
      outcome = { kind: 'not-revoked', cause: 'no-session', reason: 'no session' };
    } else {
      try {
        outcome = await this.revocation.revoke({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
      } catch (error) {
        outcome = { kind: 'not-revoked', cause: 'unreached', reason: 'revocation failed: ' + String(error) };
      }
    }
    await this.end('signed-out');
    return outcome;
  }

  private performRefresh(epoch: number, refreshToken: string): Promise<string> {
    if (this.refreshLock === null) return this.refreshWith(epoch, refreshToken);
    return this.refreshLock.run(async () => {
      // Another holder of the store may have rotated the token since this session read it, or signed out.
      const pair = await this.sharedPair();
      if (pair !== null && pair.refreshToken !== refreshToken && this.stillValid(pair)) {
        // Rotated by another holder moments ago: its access token serves here too, and a refresh of our own would
        // revoke it, since the server keeps one live access token per sign-in.
        if (epoch !== this.epoch) throw new SessionEndedError(this.state.status === 'signed-out' ? this.state.reason : 'signed-out');
        this.tokens = this.held(pair);
        this.emit({ type: 'adopted-stored-token' });
        return pair.accessToken;
      }
      let stored: string | null;
      try {
        stored = pair?.refreshToken ?? (await this.store.load());
      } catch {
        // Unreadable: the token this session holds is all it has, as without a lock.
        stored = refreshToken;
      }
      if (stored === null) {
        if (epoch === this.epoch) await this.end('no-stored-session');
        throw new SessionEndedError('no-stored-session');
      }
      const accessToken = await this.refreshWith(epoch, stored);
      if (stored !== refreshToken) this.emit({ type: 'adopted-stored-token' });
      return accessToken;
    });
  }

  private async refreshWith(epoch: number, refreshToken: string): Promise<string> {
    const outcome = await this.answerWithin(refreshToken);
    if (epoch !== this.epoch) {
      if (outcome.kind === 'granted') {
        void this.revocation
          .revoke({ accessToken: outcome.grant.accessToken, refreshToken: outcome.grant.refreshToken })
          .catch(() => undefined);
      }
      throw new SessionEndedError(this.state.status === 'signed-out' ? this.state.reason : 'signed-out');
    }
    switch (outcome.kind) {
      case 'granted':
        this.pause = null;
        this.accept(outcome.grant);
        await this.persist(outcome.grant);
        return outcome.grant.accessToken;
      case 'rejected':
        await this.end('refresh-rejected');
        throw new SessionEndedError('refresh-rejected');
      case 'confirmation-required':
        await this.end('confirmation-required');
        throw new SessionEndedError('confirmation-required');
      case 'audience-not-granted':
        await this.end('audience-not-granted');
        throw new SessionEndedError('audience-not-granted');
      case 'audience-required':
      case 'refused':
        await this.end('refresh-rejected');
        throw new SessionEndedError('refresh-rejected');
      case 'rate-limited': {
        const stated = outcome.retryAfterMs !== null;
        const waitMs = outcome.retryAfterMs ?? this.defaultRetryAfterMs;
        this.pause = { until: this.clock.now() + waitMs, stated };
        throw new RateLimitedError(waitMs, stated);
      }
      case 'unavailable': {
        // The server answered, so the refresh token was not rotated: waiting longer than its window is safe.
        const step = UNAVAILABLE_RETRY_MS[Math.min(this.unavailable, UNAVAILABLE_RETRY_MS.length - 1)] ?? REFRESH_LATER_MS;
        this.unavailable += 1;
        this.lost = 0;
        const waitMs = outcome.retryAfterMs === null ? step : Math.min(Math.max(outcome.retryAfterMs, 1_000), UNAVAILABLE_WAIT_MAX_MS);
        this.unavailableUntil = this.clock.now() + waitMs;
        throw new ServerUnavailableError(waitMs);
      }
    }
  }

  private accept(grant: TokenGrant): void {
    const receivedAt = this.clock.now();
    const lifetime = Math.max(0, grant.lifetimeMs);
    const margin = Math.min(this.marginMs, lifetime / 2);
    this.tokens = {
      accessToken: grant.accessToken,
      refreshToken: grant.refreshToken,
      refreshAt: receivedAt + lifetime - margin,
    };
    if (this.state.status !== 'signed-in') {
      this.setState({ status: 'signed-in' });
    }
  }

  /**
   * Another holder changed the shared pair: a rotation still valid is taken at once, as under the lock, so this session's
   * next call does not first meet the 401 of its revoked access token. Anything else waits for the next use.
   */
  private async sharedChanged(): Promise<void> {
    const pair = await this.sharedPair();
    const tokens = this.tokens;
    if (pair === null || tokens === null || this.state.status !== 'signed-in') return;
    if (pair.refreshToken === tokens.refreshToken || !this.stillValid(pair)) return;
    this.tokens = this.held(pair);
    this.emit({ type: 'adopted-stored-token' });
  }

  /** The pair the store shares, when it shares one and it can be read; null otherwise. */
  private async sharedPair(): Promise<SharedGrant | null> {
    if (this.sharedClock === null) return null;
    try {
      return (await this.store.loadShared?.()) ?? null;
    } catch {
      return null;
    }
  }

  private stillValid(pair: SharedGrant): boolean {
    return this.sharedClock !== null && this.sharedClock.now() < pair.validUntil;
  }

  /** A shared pair as this session holds it: its access token until its time, measured again on this session's clock. */
  private held(pair: SharedGrant): Tokens {
    if (!this.stillValid(pair)) return { accessToken: null, refreshToken: pair.refreshToken, refreshAt: Number.NEGATIVE_INFINITY };
    const left = pair.validUntil - (this.sharedClock?.now() ?? 0);
    return { accessToken: pair.accessToken, refreshToken: pair.refreshToken, refreshAt: this.clock.now() + left };
  }

  private async persist(grant: TokenGrant): Promise<void> {
    const { refreshToken } = grant;
    try {
      if (this.sharedClock !== null && this.tokens !== null && this.store.saveShared !== undefined) {
        const validUntil = this.sharedClock.now() + (this.tokens.refreshAt - this.clock.now());
        await this.store.saveShared({ refreshToken, accessToken: grant.accessToken, validUntil });
      } else {
        await this.store.save(refreshToken);
      }
      if (this.saveFailed) {
        this.saveFailed = false;
        this.emit({ type: 'persisted' });
      }
    } catch (error) {
      this.saveFailed = true;
      this.emit({ type: 'persist-failed', operation: 'save', error });
    }
  }

  private async end(reason: SessionEndReason): Promise<void> {
    this.epoch += 1;
    this.tokens = null;
    this.inflight = null;
    this.pause = null;
    this.stopRetrying();
    try {
      await this.store.clear();
    } catch (error) {
      this.emit({ type: 'persist-failed', operation: 'clear', error });
    }
    this.setState({ status: 'signed-out', reason });
  }

  private requireTokens(): Tokens {
    if (this.state.status !== 'signed-in' || this.tokens === null) {
      throw new SessionEndedError(this.state.status === 'signed-out' ? this.state.reason : 'no-stored-session');
    }
    return this.tokens;
  }

  private setState(state: SessionState): void {
    this.state = state;
    this.emit({ type: 'state', state });
  }

  private emit(event: SessionEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }
}
