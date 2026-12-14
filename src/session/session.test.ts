import { vi } from 'vitest';
import { RateLimitedError, SessionEndedError } from './errors.js';
import { revocationUnavailable, type SharedGrant } from './ports.js';
import { Session, type SessionEvent } from './session.js';
import { FakeClock, ManualTransport, MemoryStore, RecordingRevocation, grant, settle } from './test-fakes.js';

function setup(stored: string | null = null) {
  const clock = new FakeClock();
  const store = new MemoryStore(stored);
  const transport = new ManualTransport();
  const revocation = new RecordingRevocation();
  // Timers that never fire: these tests answer each refresh by hand, or leave it waiting on purpose,
  // and a real 10-second timeout would reject it later, inside some other test.
  const session = new Session({ serverId: 'server-a', transport, store, clock, revocation, schedule: () => () => undefined });
  const events: SessionEvent[] = [];
  session.subscribe((event) => events.push(event));
  return { clock, store, transport, revocation, session, events };
}

async function signedIn(lifetimeMs = 900_000) {
  const context = setup();
  const first = grant(lifetimeMs);
  await context.session.begin(first);
  return { ...context, first };
}

describe('Session: start and begin', () => {
  it('is signed out without a stored refresh token, and says why', async () => {
    const { session, transport } = setup();
    await expect(session.start()).resolves.toEqual({ status: 'signed-out', reason: 'no-stored-session' });
    await expect(session.accessToken()).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'no-stored-session' });
    expect(transport.received).toEqual([]);
  });

  it('restores a stored refresh token and refreshes on first use', async () => {
    const { session, transport, store } = setup('ef-stored'.padEnd(64, '0'));
    await session.start();
    expect(session.status()).toEqual({ status: 'signed-in' });
    const pending = session.accessToken();
    expect(transport.received).toEqual(['ef-stored'.padEnd(64, '0')]);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await expect(pending).resolves.toBe(next.accessToken);
    expect(store.value).toBe(next.refreshToken);
  });

  it('persists only the refresh token', async () => {
    const { store, first } = await signedIn();
    expect(store.saves).toEqual([first.refreshToken]);
  });

  it('passes opaque tokens through unchanged', async () => {
    const { session, first } = await signedIn();
    expect(first.accessToken).toMatch(/^[0-9a-f]{64}$/);
    await expect(session.accessToken()).resolves.toBe(first.accessToken);
  });
});

describe('Session: expiry from receipt time plus stated lifetime', () => {
  it('refreshes 60 s before the stated lifetime runs out, by the monotonic clock', async () => {
    const { session, clock, transport, first } = await signedIn(900_000);
    clock.advance(839_999);
    await expect(session.accessToken()).resolves.toBe(first.accessToken);
    expect(transport.waiting).toBe(0);
    clock.advance(1);
    void session.accessToken();
    expect(transport.waiting).toBe(1);
  });

  it('caps the margin at half a short lifetime', async () => {
    const { session, clock, transport, first } = await signedIn(10_000);
    clock.advance(4_999);
    await expect(session.accessToken()).resolves.toBe(first.accessToken);
    clock.advance(1);
    void session.accessToken();
    expect(transport.waiting).toBe(1);
  });

  it('never reads the device wall clock', async () => {
    const wallClock = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('the wall clock was read');
    });
    try {
      const { session, clock, transport } = await signedIn(900_000);
      clock.advance(900_000);
      const pending = session.accessToken();
      transport.answer({ kind: 'granted', grant: grant() });
      await pending;
    } finally {
      wallClock.mockRestore();
    }
  });
});

describe('Session: single-flight refresh', () => {
  it('shares one refresh between concurrent callers', async () => {
    const { session, clock, transport } = await signedIn();
    clock.advance(900_000);
    const callers = [session.accessToken(), session.accessToken(), session.accessToken(), session.ensureFresh(), session.refresh()];
    expect(transport.received).toHaveLength(1);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    const results = await Promise.all(callers);
    expect(results).toEqual([next.accessToken, next.accessToken, next.accessToken, undefined, next.accessToken]);
    expect(transport.received).toHaveLength(1);
  });

  it('a foreground transition during a refresh joins it', async () => {
    const { session, clock, transport } = await signedIn();
    clock.advance(900_000);
    const inflight = session.accessToken();
    const foreground = session.ensureFresh();
    const again = session.ensureFresh();
    expect(transport.received).toHaveLength(1);
    transport.answer({ kind: 'granted', grant: grant() });
    await Promise.all([inflight, foreground, again]);
    expect(transport.received).toHaveLength(1);
  });

  it('starts a new refresh once the previous one has finished', async () => {
    const { session, clock, transport } = await signedIn();
    clock.advance(900_000);
    const first = session.accessToken();
    transport.answer({ kind: 'granted', grant: grant() });
    await first;
    clock.advance(900_000);
    void session.accessToken();
    expect(transport.received).toHaveLength(2);
  });

  it('sends the rotated refresh token on the next refresh', async () => {
    const { session, clock, transport, first } = await signedIn();
    clock.advance(900_000);
    const second = grant();
    const one = session.accessToken();
    transport.answer({ kind: 'granted', grant: second });
    await one;
    clock.advance(900_000);
    void session.accessToken();
    expect(transport.received).toEqual([first.refreshToken, second.refreshToken]);
  });
});

describe('Session: refusals', () => {
  it('ends on 403 with confirmation-required and never retries', async () => {
    const { session, clock, transport, store } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.answer({ kind: 'confirmation-required' });
    await expect(pending).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'confirmation-required' });
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'confirmation-required' });
    expect(store.value).toBeNull();
    await expect(session.accessToken()).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'confirmation-required' });
    await expect(session.refresh()).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'confirmation-required' });
    expect(transport.received).toHaveLength(1);
  });

  it('ends on 401 with refresh-rejected and never retries', async () => {
    const { session, clock, transport, store } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.answer({ kind: 'rejected' });
    await expect(pending).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'refresh-rejected' });
    expect(store.value).toBeNull();
    await expect(session.accessToken()).rejects.toBeInstanceOf(SessionEndedError);
    expect(transport.received).toHaveLength(1);
  });

  it('ends on a 403 refusing the application with audience-not-granted, never confirmation-required, and never retries', async () => {
    const { session, clock, transport, store } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.answer({ kind: 'audience-not-granted' });
    await expect(pending).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'audience-not-granted' });
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'audience-not-granted' });
    expect(store.value).toBeNull();
    await expect(session.refresh()).rejects.toMatchObject({ reason: 'audience-not-granted' });
    expect(transport.received).toHaveLength(1);
  });

  it('ends on a 403 asking for tokens that name the application as on a 401, and never retries', async () => {
    const { session, clock, transport, store } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.answer({ kind: 'audience-required' });
    await expect(pending).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'refresh-rejected' });
    expect(store.value).toBeNull();
    expect(transport.received).toHaveLength(1);
  });

  it('ends on a 403 of a type it does not know as on a 401, never asking to confirm', async () => {
    const { session, clock, transport } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.answer({ kind: 'refused' });
    await expect(pending).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'refresh-rejected' });
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'refresh-rejected' });
  });

  it('honours Retry-After on 429: no request until it has passed', async () => {
    const { session, clock, transport } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.answer({ kind: 'rate-limited', retryAfterMs: 30_000 });
    await expect(pending).rejects.toMatchObject({ name: 'RateLimitedError', retryAfterMs: 30_000, stated: true });
    expect(session.status()).toEqual({ status: 'signed-in' });

    clock.advance(29_000);
    const early = session.accessToken();
    await expect(early).rejects.toBeInstanceOf(RateLimitedError);
    await early.catch((error: RateLimitedError) => expect(error.retryAfterMs).toBe(1_000));
    expect(transport.received).toHaveLength(1);

    clock.advance(1_000);
    void session.accessToken();
    expect(transport.received).toHaveLength(2);
  });

  it('pauses for the default when a 429 carries no Retry-After, and says the pause was not stated', async () => {
    const { session, clock, transport } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.answer({ kind: 'rate-limited', retryAfterMs: null });
    await expect(pending).rejects.toMatchObject({ name: 'RateLimitedError', retryAfterMs: 60_000, stated: false });
    clock.advance(59_999);
    await expect(session.accessToken()).rejects.toBeInstanceOf(RateLimitedError);
    expect(transport.received).toHaveLength(1);
  });

  it('keeps the session through a transport failure and retries on the next use', async () => {
    const { session, clock, transport } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    transport.fail(new Error('network down'));
    await expect(pending).rejects.toThrow('network down');
    expect(session.status()).toEqual({ status: 'signed-in' });
    void session.accessToken();
    expect(transport.received).toHaveLength(2);
  });
});

describe('Session: authorized calls', () => {
  it('refreshes once on 401 and repeats the call with the new token', async () => {
    const { session, transport, first } = await signedIn();
    const sent: string[] = [];
    const next = grant();
    const result = session.run(async (token) => {
      sent.push(token);
      return sent.length === 1 ? { unauthorized: true } : { unauthorized: false, value: 'ok' };
    });
    await settle();
    transport.answer({ kind: 'granted', grant: next });
    await expect(result).resolves.toBe('ok');
    expect(sent).toEqual([first.accessToken, next.accessToken]);
  });

  it('ends the session at once, with no refresh, when a call refuses the account this application', async () => {
    const { session, transport, store } = await signedIn();
    const result = session.run(async () => ({ unauthorized: false, audienceNotGranted: true }) as const);
    await expect(result).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'audience-not-granted' });
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'audience-not-granted' });
    expect(store.value).toBeNull();
    expect(transport.received).toHaveLength(0);
  });

  it('keeps the session and its tokens when a call is refused until the password changes, and says so once', async () => {
    const { session, transport, store } = await signedIn();
    const heard: unknown[] = [];
    session.subscribe((event) => heard.push(event));
    const kept = store.value;
    const refusal = { detail: 'Choose a new password to go on.', form: 'identity.password_change' };
    const result = session.run(async () => ({ unauthorized: false, passwordChangeRequired: refusal }) as const);
    await expect(result).rejects.toMatchObject({ name: 'PasswordChangeRequiredError', detail: refusal.detail, form: refusal.form });
    expect(session.status()).toEqual({ status: 'signed-in' });
    expect(store.value).toEqual(kept);
    expect(transport.received).toHaveLength(0);
    expect(heard).toEqual([{ type: 'password-change-required', ...refusal }]);
    await expect(session.run(async () => ({ unauthorized: false, value: 'ok' }) as const)).resolves.toBe('ok');
  });

  it('ends the session at once, as a sign-in again, when a call asks for tokens that name the application', async () => {
    const { session, transport, store } = await signedIn();
    const result = session.run(async () => ({ unauthorized: false, audienceRequired: true }) as const);
    await expect(result).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'refresh-rejected' });
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'refresh-rejected' });
    expect(store.value).toBeNull();
    expect(transport.received).toHaveLength(0);
  });

  it('ends the session when the fresh token is refused too', async () => {
    const { session, transport } = await signedIn();
    const result = session.run(async () => ({ unauthorized: true }) as const);
    await settle();
    transport.answer({ kind: 'granted', grant: grant() });
    await expect(result).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'access-rejected' });
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'access-rejected' });
  });

  it('turns many concurrent 401s on the same token into exactly one refresh', async () => {
    const { session, transport, first } = await signedIn();
    const next = grant();
    const sent: string[] = [];
    const call = async (token: string) => {
      sent.push(token);
      return token === first.accessToken ? ({ unauthorized: true } as const) : ({ unauthorized: false, value: token } as const);
    };
    const results = Promise.all([session.run(call), session.run(call), session.run(call), session.run(call)]);
    await settle();
    expect(transport.received).toHaveLength(1);
    transport.answer({ kind: 'granted', grant: next });
    await expect(results).resolves.toEqual([next.accessToken, next.accessToken, next.accessToken, next.accessToken]);
    expect(transport.received).toHaveLength(1);
    expect(sent.filter((token) => token === next.accessToken)).toHaveLength(4);
  });

  it('recovers when the clock stopped while the device slept: the token looks alive, the server says 401, one refresh follows', async () => {
    const { session, transport, first } = await signedIn(900_000);
    // Two hours asleep on a clock that does not count sleep: the clock has not moved.
    await expect(session.accessToken()).resolves.toBe(first.accessToken);
    const next = grant();
    const sent: string[] = [];
    const result = session.run(async (token) => {
      sent.push(token);
      return token === first.accessToken ? { unauthorized: true } : { unauthorized: false, value: 'ok' };
    });
    await settle();
    transport.answer({ kind: 'granted', grant: next });
    await expect(result).resolves.toBe('ok');
    expect(sent).toEqual([first.accessToken, next.accessToken]);
    expect(transport.received).toHaveLength(1);
  });

  it('does not let an old token clear a newer one', async () => {
    const { session, clock, transport, first } = await signedIn();
    clock.advance(900_000);
    const next = grant();
    const pending = session.accessToken();
    transport.answer({ kind: 'granted', grant: next });
    await pending;
    session.invalidate(first.accessToken);
    await expect(session.accessToken()).resolves.toBe(next.accessToken);
    expect(transport.received).toHaveLength(1);
  });
});

describe('Session: sign-out', () => {
  it('revokes the current tokens, clears the store, and reports what the server confirmed', async () => {
    const { session, revocation, store, first } = await signedIn();
    await expect(session.signOut()).resolves.toEqual({ kind: 'revoked' });
    expect(revocation.revoked).toEqual([{ accessToken: first.accessToken, refreshToken: first.refreshToken }]);
    expect(store.value).toBeNull();
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'signed-out' });
  });

  it('reports not-revoked when revocation is unavailable, and still signs out locally', async () => {
    const store = new MemoryStore();
    const session = new Session({
      serverId: 's',
      transport: new ManualTransport(),
      store,
      clock: new FakeClock(),
      revocation: revocationUnavailable,
    });
    await session.begin(grant());
    const outcome = await session.signOut();
    expect(outcome).toEqual({ kind: 'not-revoked', cause: 'unavailable', reason: 'revocation is not available for this server' });
    expect(store.value).toBeNull();
  });

  it('refreshes a session restored without an access token, then revokes with the fresh pair', async () => {
    const { session, transport, revocation, store } = setup('ef-stored'.padEnd(64, '0'));
    await session.start();
    const pending = session.signOut();
    await Promise.resolve();
    expect(transport.received).toEqual(['ef-stored'.padEnd(64, '0')]);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await expect(pending).resolves.toEqual({ kind: 'revoked' });
    expect(revocation.revoked).toEqual([{ accessToken: next.accessToken, refreshToken: next.refreshToken }]);
    expect(store.value).toBeNull();
  });

  it('refreshes an access token that is due before it revokes', async () => {
    const { session, clock, transport, revocation } = await signedIn(900_000);
    clock.advance(900_000);
    const pending = session.signOut();
    await Promise.resolve();
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await pending;
    expect(revocation.revoked).toEqual([{ accessToken: next.accessToken, refreshToken: next.refreshToken }]);
  });

  it('revokes nothing when the restored session cannot refresh, and still signs out locally', async () => {
    const { session, transport, revocation, store } = setup('ef-stored'.padEnd(64, '0'));
    await session.start();
    const pending = session.signOut();
    await Promise.resolve();
    transport.answer({ kind: 'rejected' });
    await expect(pending).resolves.toEqual({ kind: 'not-revoked', cause: 'no-session', reason: 'no session' });
    expect(revocation.revoked).toEqual([]);
    expect(store.value).toBeNull();
    expect(session.status().status).toBe('signed-out');
  });

  it('reports not-revoked when revocation throws', async () => {
    const { session, revocation } = await signedIn();
    revocation.throwError = new Error('offline');
    await expect(session.signOut()).resolves.toEqual({ kind: 'not-revoked', cause: 'unreached', reason: 'revocation failed: Error: offline' });
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'signed-out' });
  });

  it('discards a refresh that completes after sign-out, and revokes what it brought', async () => {
    const { session, clock, transport, revocation } = await signedIn();
    clock.advance(900_000);
    const pending = session.accessToken();
    await session.signOut();
    const late = grant();
    transport.answer({ kind: 'granted', grant: late });
    await expect(pending).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'signed-out' });
    await settle();
    expect(revocation.revoked.map((tokens) => tokens.refreshToken)).toContain(late.refreshToken);
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'signed-out' });
    await expect(session.accessToken()).rejects.toBeInstanceOf(SessionEndedError);
  });
});

describe('Session: persistence failures', () => {
  it('reports a failed save and keeps the session in memory', async () => {
    const { session, store, events } = setup();
    store.failSave = true;
    const first = grant();
    await session.begin(first);
    expect(events).toContainEqual(expect.objectContaining({ type: 'persist-failed', operation: 'save' }));
    await expect(session.accessToken()).resolves.toBe(first.accessToken);
  });

  it('reports a save that succeeds after one that failed, so a client can take back its warning', async () => {
    const { session, store, events } = setup();
    store.failSave = true;
    await session.begin(grant());
    store.failSave = false;
    await session.begin(grant());
    const persistence = events.filter((event) => event.type !== 'state').map((event) => event.type);
    expect(persistence).toEqual(['persist-failed', 'persisted']);
  });

  it('says nothing about a save that succeeds with no failure before it', async () => {
    const { session, events } = setup();
    await session.begin(grant());
    expect(events.some((event) => event.type === 'persisted')).toBe(false);
  });

  it('reports a failed clear as such: the device may still hold the refresh token after a sign-out', async () => {
    const { session, store, events } = await signedIn();
    store.failClear = true;
    await session.signOut();
    expect(events).toContainEqual(expect.objectContaining({ type: 'persist-failed', operation: 'clear' }));
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'persist-failed', operation: 'save' }));
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'signed-out' });
  });

  it('announces state changes', async () => {
    const { session, events } = await signedIn();
    await session.signOut();
    expect(events.filter((event) => event.type === 'state').map((event) => (event.type === 'state' ? event.state : null))).toEqual([
      { status: 'signed-in' },
      { status: 'signed-out', reason: 'signed-out' },
    ]);
  });
});

describe('Session: a refresh with no usable answer', () => {
  /** A session whose timers run on the fake clock, only when the test moves it. */
  async function timed(finalError?: (error: unknown) => boolean) {
    const clock = new FakeClock();
    const store = new MemoryStore();
    const transport = new ManualTransport();
    const timers: { at: number; run: () => void; cancelled: boolean }[] = [];
    const schedule = (run: () => void, ms: number) => {
      const timer = { at: clock.now() + ms, run, cancelled: false };
      timers.push(timer);
      return () => {
        timer.cancelled = true;
      };
    };
    const session = new Session({ serverId: 'server-a', transport, store, clock, revocation: new RecordingRevocation(), schedule, ...(finalError ? { finalError } : {}) });
    const first = grant();
    await session.begin(first);
    const sentAt: number[] = [];
    const refresh = transport.refresh.bind(transport);
    transport.refresh = (token: string) => {
      sentAt.push(clock.now());
      return refresh(token);
    };
    /** Moves the clock by `ms`, running every timer that falls due, in order. */
    const pass = async (ms: number) => {
      const end = clock.now() + ms;
      for (;;) {
        await settle();
        const due = timers.filter((timer) => !timer.cancelled && timer.at <= end).sort((a, b) => a.at - b.at)[0];
        if (due === undefined) break;
        clock.advance(due.at - clock.now());
        due.cancelled = true;
        due.run();
      }
      clock.advance(end - clock.now());
      await settle();
    };
    const waiting = () => timers.filter((timer) => !timer.cancelled).length;
    clock.advance(900_000);
    const start = clock.now();
    return { session, transport, first, sentAt, pass, waiting, start };
  }

  it('fails its callers at once and is tried again by itself: every attempt inside the 60-second window, with the same refresh token', async () => {
    const { session, transport, first, sentAt, pass, waiting, start } = await timed();
    const caller = session.accessToken();
    await pass(10_000);
    await expect(caller).rejects.toMatchObject({ name: 'RefreshTimeoutError' });
    await pass(60_000);
    expect(sentAt.map((at) => at - start)).toEqual([0, 11_000, 25_000, 45_000]);
    expect(transport.received).toEqual([first.refreshToken, first.refreshToken, first.refreshToken, first.refreshToken]);
    expect(session.status()).toEqual({ status: 'signed-in' });
    // Past the window it goes on, every 30 seconds after each lost attempt, as long as it takes.
    expect(waiting()).toBe(1);
    await pass(80_000);
    expect(sentAt.map((at) => at - start)).toEqual([0, 11_000, 25_000, 45_000, 85_000, 125_000]);
    expect(session.status()).toEqual({ status: 'signed-in' });
  });

  it('waits out a 503 for its Retry-After: calls meanwhile fail without a request, then it is tried again by itself', async () => {
    const { session, transport, sentAt, pass, start } = await timed();
    const caller = session.accessToken();
    transport.answer({ kind: 'unavailable', retryAfterMs: 20_000 });
    await expect(caller).rejects.toMatchObject({ name: 'ServerUnavailableError', retryAfterMs: 20_000 });
    await pass(5_000);
    await expect(session.accessToken()).rejects.toMatchObject({ name: 'ServerUnavailableError', retryAfterMs: 15_000 });
    expect(sentAt).toHaveLength(1);
    await pass(15_000);
    expect(sentAt.map((at) => at - start)).toEqual([0, 20_000]);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await pass(0);
    await expect(session.accessToken()).resolves.toBe(next.accessToken);
    expect(session.status()).toEqual({ status: 'signed-in' });
  });

  it('backs off after a 5xx with no Retry-After, never ends the session on it, and a 401 after it still ends it', async () => {
    const { session, transport, sentAt, pass, start } = await timed();
    void session.accessToken().catch(() => undefined);
    for (const wait of [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000, 30_000]) {
      transport.answer({ kind: 'unavailable', retryAfterMs: null });
      await pass(wait);
    }
    // 1, 2, 4, 8, 16 s, then every 30 s: the steps, from each answer.
    expect(sentAt.map((at) => at - start)).toEqual([0, 1_000, 3_000, 7_000, 15_000, 31_000, 61_000, 91_000, 121_000]);
    expect(session.status()).toEqual({ status: 'signed-in' });
    transport.answer({ kind: 'rejected' });
    await pass(60_000);
    expect(session.status()).toEqual({ status: 'signed-out', reason: 'refresh-rejected' });
    expect(sentAt).toHaveLength(9);
  });

  it('waits at most two minutes for a Retry-After on a 5xx', async () => {
    const { session, transport, sentAt, pass, start } = await timed();
    void session.accessToken().catch(() => undefined);
    transport.answer({ kind: 'unavailable', retryAfterMs: 3_600_000 });
    await pass(120_000);
    expect(sentAt.map((at) => at - start)).toEqual([0, 120_000]);
  });

  it('stops at the first answer, and the next caller has the token without a request', async () => {
    const { session, transport, sentAt, pass, waiting, start } = await timed();
    const caller = session.accessToken();
    transport.fail(new TypeError('Network request failed'));
    await expect(caller).rejects.toThrow('Network request failed');
    await pass(1_000);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await pass(0);
    await expect(session.accessToken()).resolves.toBe(next.accessToken);
    expect(sentAt.map((at) => at - start)).toEqual([0, 1_000]);
    expect(waiting()).toBe(0);
  });

  it('drops a late answer to an attempt that timed out, and keeps the one its retry got', async () => {
    const { session, transport, pass } = await timed();
    void session.accessToken().catch(() => undefined);
    await pass(11_000);
    const late = grant();
    const retried = grant();
    transport.answer({ kind: 'granted', grant: late });
    transport.answer({ kind: 'granted', grant: retried });
    await pass(0);
    await expect(session.accessToken()).resolves.toBe(retried.accessToken);
  });

  it('is not tried again after an answer, an error marked final, or a sign-out', async () => {
    const answered = await timed();
    const refused = answered.session.accessToken();
    answered.transport.answer({ kind: 'rejected' });
    await expect(refused).rejects.toMatchObject({ reason: 'refresh-rejected' });
    await answered.pass(60_000);
    expect(answered.sentAt).toHaveLength(1);

    const limited = await timed();
    const paused = limited.session.accessToken();
    limited.transport.answer({ kind: 'rate-limited', retryAfterMs: 0 });
    await expect(paused).rejects.toBeInstanceOf(RateLimitedError);
    await limited.pass(60_000);
    expect(limited.sentAt).toHaveLength(1);

    const final = await timed((error) => error instanceof Error && error.name === 'ServerRefusedError');
    const needsUpdate = final.session.accessToken();
    final.transport.fail(Object.assign(new Error('needs a newer version'), { name: 'ServerRefusedError' }));
    await expect(needsUpdate).rejects.toThrow('needs a newer version');
    await final.pass(60_000);
    expect(final.sentAt).toHaveLength(1);

    const signingOut = await timed();
    const lost = signingOut.session.accessToken();
    signingOut.transport.fail(new TypeError('Network request failed'));
    await expect(lost).rejects.toThrow();
    expect(signingOut.waiting()).toBe(1);
    // Sign-out refreshes first, the access token being due; that attempt is lost too.
    const out = signingOut.session.signOut();
    await signingOut.pass(0);
    signingOut.transport.fail(new TypeError('Network request failed'));
    await out;
    expect(signingOut.waiting()).toBe(0);
    await signingOut.pass(60_000);
    expect(signingOut.sentAt).toHaveLength(2);
    expect(signingOut.waiting()).toBe(0);
    expect(signingOut.session.status()).toEqual({ status: 'signed-out', reason: 'signed-out' });
  });
});

/** One lock for every session given it, as Web Locks are one per origin and name: each task waits for the last. */
function sharedLock() {
  let last: Promise<unknown> = Promise.resolve();
  return {
    run<T>(task: () => Promise<T>): Promise<T> {
      const next = last.then(task);
      last = next.catch(() => undefined);
      return next;
    },
  };
}

describe('Session: a store shared with other sessions, under a refresh lock', () => {
  /** Two sessions (two tabs) restored from one stored sign-in, over one store and one server. */
  async function twoTabs(lock = sharedLock()) {
    const events: SessionEvent[][] = [[], []];
    const clock = new FakeClock();
    const store = new MemoryStore('ef-shared'.padEnd(64, '0'));
    const transport = new ManualTransport();
    const revocation = new RecordingRevocation();
    const tab = () => new Session({ serverId: 'server-a', transport, store, clock, revocation, schedule: () => () => undefined, refreshLock: lock });
    const [one, two] = [tab(), tab()];
    await one.start();
    await two.start();
    one.subscribe((event) => events[0]!.push(event));
    two.subscribe((event) => events[1]!.push(event));
    const adopted = (index: 0 | 1) => events[index]!.filter((event) => event.type === 'adopted-stored-token').length;
    return { store, transport, one, two, adopted };
  }

  it('refreshes one after the other, each with the token the store holds then: none is sent twice', async () => {
    const { store, transport, one, two, adopted } = await twoTabs();
    const first = one.accessToken();
    const second = two.accessToken();
    await settle();
    expect(transport.received).toEqual(['ef-shared'.padEnd(64, '0')]);
    const rotated = grant();
    transport.answer({ kind: 'granted', grant: rotated });
    await expect(first).resolves.toBe(rotated.accessToken);
    await settle();
    expect(transport.received).toEqual(['ef-shared'.padEnd(64, '0'), rotated.refreshToken]);
    const again = grant();
    transport.answer({ kind: 'granted', grant: again });
    await expect(second).resolves.toBe(again.accessToken);
    expect(store.value).toBe(again.refreshToken);
    // Only the second refreshed with a token not its own, and says so: the stored one may be another account's.
    expect([adopted(0), adopted(1)]).toEqual([0, 1]);
  });

  it('says it adopted the stored token when another session signed in anew, and not on its own refreshes', async () => {
    const { store, transport, one, adopted } = await twoTabs();
    const own = one.accessToken();
    await settle();
    transport.answer({ kind: 'granted', grant: grant(1_000) });
    await own;
    expect(adopted(0)).toBe(0);
    store.value = 'ef-other-sign-in'.padEnd(64, '0');
    const next = one.refresh();
    await settle();
    expect(transport.received.at(-1)).toBe('ef-other-sign-in'.padEnd(64, '0'));
    transport.answer({ kind: 'granted', grant: grant() });
    await next;
    expect(adopted(0)).toBe(1);
  });

  it('is signed out, sending nothing, when another session cleared the store', async () => {
    const { store, transport, one } = await twoTabs();
    store.value = null;
    await expect(one.accessToken()).rejects.toMatchObject({ name: 'SessionEndedError', reason: 'no-stored-session' });
    expect(transport.received).toEqual([]);
    expect(one.status()).toEqual({ status: 'signed-out', reason: 'no-stored-session' });
  });

  it('refreshes with the token it holds when the store cannot be read', async () => {
    const { store, transport, one } = await twoTabs();
    vi.spyOn(store, 'load').mockRejectedValue(new Error('storage unavailable'));
    const pending = one.accessToken();
    await settle();
    expect(transport.received).toEqual(['ef-shared'.padEnd(64, '0')]);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await expect(pending).resolves.toBe(next.accessToken);
  });
});

/** A store that shares the whole pair, as a browser's tabs over one origin's storage do. */
class SharedStore extends MemoryStore {
  pair: SharedGrant | null = null;
  readonly watchers = new Set<() => void>();
  /** Whether the store tells its watchers of a change, as a browser's does; off, a session learns of one on use. */
  watched = false;
  async loadShared(): Promise<SharedGrant | null> {
    return this.pair;
  }
  async saveShared(grant: SharedGrant): Promise<void> {
    this.pair = grant;
    this.value = grant.refreshToken;
    this.saves.push(grant.refreshToken);
    // As a browser's storage event, which every other tab gets; the writer's own session ignores its own pair.
    if (this.watched) for (const watcher of this.watchers) watcher();
  }
  watchShared(listener: () => void): () => void {
    this.watchers.add(listener);
    return () => this.watchers.delete(listener);
  }
}

describe('Session: a pair shared with other sessions, since the server keeps one live access token per sign-in', () => {
  /** Two tabs over one store and one server, each with its own monotonic clock, both reading one shared clock. */
  function tabs() {
    const shared = new FakeClock();
    const store = new SharedStore();
    const transport = new ManualTransport();
    const revocation = new RecordingRevocation();
    const lock = sharedLock();
    const tab = () => {
      const clock = new FakeClock();
      const events: SessionEvent[] = [];
      const session = new Session({ serverId: 'server-a', transport, store, clock, revocation, schedule: () => () => undefined, refreshLock: lock, sharedClock: shared });
      session.subscribe((event) => events.push(event));
      return { session, clock, events };
    };
    return { shared, store, transport, tab };
  }

  it('saves the pair it was granted, valid until the margin before its lifetime ends on the shared clock', async () => {
    const { shared, store, tab } = tabs();
    const one = tab();
    const first = grant(900_000);
    await one.session.begin(first);
    expect(store.pair).toEqual({ refreshToken: first.refreshToken, accessToken: first.accessToken, validUntil: shared.now() + 840_000 });
  });

  it('opens on a stored pair that is still valid, without a request, so that it revokes no other tab\'s token', async () => {
    const { store, transport, tab } = tabs();
    const first = grant(900_000);
    await tab().session.begin(first);
    const two = tab();
    await two.session.start();
    await expect(two.session.accessToken()).resolves.toBe(first.accessToken);
    expect(transport.received).toEqual([]);
    expect(store.pair?.accessToken).toBe(first.accessToken);
  });

  it('opens on a stored pair whose access token is past its time, and refreshes with its refresh token on first use', async () => {
    const { shared, transport, tab } = tabs();
    const first = grant(900_000);
    await tab().session.begin(first);
    shared.advance(840_000);
    const two = tab();
    await two.session.start();
    const pending = two.session.accessToken();
    await settle();
    expect(transport.received).toEqual([first.refreshToken]);
    transport.answer({ kind: 'granted', grant: grant() });
    await pending;
  });

  it('takes the pair another tab just rotated instead of refreshing again, and says so', async () => {
    const { shared, store, transport, tab } = tabs();
    const one = tab();
    await one.session.begin(grant(900_000));
    const two = tab();
    await two.session.start();
    // Both due: the first refreshes, the second finds its rotation under the lock and takes it.
    shared.advance(840_000);
    one.clock.advance(840_000);
    two.clock.advance(840_000);
    const first = one.session.accessToken();
    const second = two.session.accessToken();
    await settle();
    const rotated = grant(900_000);
    transport.answer({ kind: 'granted', grant: rotated });
    await expect(first).resolves.toBe(rotated.accessToken);
    await expect(second).resolves.toBe(rotated.accessToken);
    expect(transport.received).toHaveLength(1);
    expect(store.pair?.refreshToken).toBe(rotated.refreshToken);
    expect(two.events.filter((event) => event.type === 'adopted-stored-token')).toHaveLength(1);
    expect(one.events.filter((event) => event.type === 'adopted-stored-token')).toHaveLength(0);
  });

  it('on a 401 after another tab rotated, takes its pair and repeats the call, with no refresh of its own', async () => {
    const { shared, transport, tab } = tabs();
    const one = tab();
    const first = grant(900_000);
    await one.session.begin(first);
    const two = tab();
    await two.session.start();
    // The other tab refreshes on its own (a rotation the server pairs with a new access token, revoking this one's).
    shared.advance(840_000);
    two.clock.advance(840_000);
    const rotating = two.session.accessToken();
    await settle();
    const rotated = grant(900_000);
    transport.answer({ kind: 'granted', grant: rotated });
    await rotating;
    const used: string[] = [];
    const value = await one.session.run(async (token) => {
      used.push(token);
      return token === rotated.accessToken ? { unauthorized: false, value: 'read' } : { unauthorized: true };
    });
    expect(value).toBe('read');
    expect(used).toEqual([first.accessToken, rotated.accessToken]);
    expect(transport.received).toHaveLength(1);
    expect(one.session.status()).toEqual({ status: 'signed-in' });
  });

  it("does not take another tab's pair once its access token is past its time: refreshes with its refresh token", async () => {
    const { shared, transport, tab } = tabs();
    const one = tab();
    await one.session.begin(grant(900_000));
    const two = tab();
    await two.session.start();
    shared.advance(840_000);
    two.clock.advance(840_000);
    const rotating = two.session.accessToken();
    await settle();
    const rotated = grant(900_000);
    transport.answer({ kind: 'granted', grant: rotated });
    await rotating;
    // Long after, the rotated pair is past its time too: this tab refreshes with its refresh token, not its access token.
    shared.advance(840_000);
    one.clock.advance(1_680_000);
    const pending = one.session.accessToken();
    await settle();
    expect(transport.received.at(-1)).toBe(rotated.refreshToken);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await expect(pending).resolves.toBe(next.accessToken);
  });

  it("takes another tab's rotation as soon as the store says so: its next call meets no 401", async () => {
    const { shared, store, transport, tab } = tabs();
    store.watched = true;
    const one = tab();
    const first = grant(900_000);
    await one.session.begin(first);
    const two = tab();
    await two.session.start();
    shared.advance(840_000);
    two.clock.advance(840_000);
    const rotating = two.session.accessToken();
    await settle();
    const rotated = grant(900_000);
    transport.answer({ kind: 'granted', grant: rotated });
    await rotating;
    await settle();

    const used: string[] = [];
    await one.session.run(async (token) => {
      used.push(token);
      return token === rotated.accessToken ? { unauthorized: false, value: 'read' } : { unauthorized: true };
    });
    expect(used).toEqual([rotated.accessToken]);
    expect(one.events.filter((event) => event.type === 'adopted-stored-token')).toHaveLength(1);
    expect(two.events.filter((event) => event.type === 'adopted-stored-token')).toHaveLength(0);
    expect(transport.received).toHaveLength(1);
  });

  it('stops listening to its store once it is disposed', async () => {
    const { store, tab } = tabs();
    const one = tab();
    expect(store.watchers.size).toBe(1);
    one.session.dispose();
    expect(store.watchers.size).toBe(0);
  });

  it('leaves a changed pair past its time to the next use', async () => {
    const { shared, store, transport, tab } = tabs();
    const one = tab();
    const first = grant(900_000);
    await one.session.begin(first);
    store.pair = { refreshToken: 'ef-other'.padEnd(64, '0'), accessToken: 'ac-other'.padEnd(64, '0'), validUntil: shared.now() - 1 };
    for (const watcher of store.watchers) watcher();
    await settle();
    await expect(one.session.accessToken()).resolves.toBe(first.accessToken);
    expect(transport.received).toEqual([]);
    expect(one.events.filter((event) => event.type === 'adopted-stored-token')).toHaveLength(0);
  });

  it('reads a store that holds only a refresh token, as an older build wrote it, and refreshes with it', async () => {
    const { store, transport, tab } = tabs();
    store.value = 'ef-older'.padEnd(64, '0');
    const one = tab();
    await one.session.start();
    const pending = one.session.accessToken();
    await settle();
    expect(transport.received).toEqual(['ef-older'.padEnd(64, '0')]);
    const next = grant();
    transport.answer({ kind: 'granted', grant: next });
    await pending;
    // From now on the pair is shared.
    expect(store.pair?.refreshToken).toBe(next.refreshToken);
  });
});
