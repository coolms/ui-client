import { vi } from 'vitest';
import { SessionRegistry } from './registry.js';
import { FakeClock, ManualTransport, MemoryStore, RecordingRevocation, grant, settle } from './test-fakes.js';

function server(registry: SessionRegistry, serverId: string) {
  const transport = new ManualTransport();
  const store = new MemoryStore();
  const revocation = new RecordingRevocation();
  const clock = new FakeClock();
  const session = registry.add({ serverId, transport, store, revocation, clock });
  return { transport, store, revocation, clock, session };
}

describe('SessionRegistry: isolation between servers', () => {
  it("never sends one server's token to another", async () => {
    const registry = new SessionRegistry();
    const a = server(registry, 'server-a');
    const b = server(registry, 'server-b');
    const grantA = grant(900_000, 'a');
    const grantB = grant(900_000, 'b');
    await a.session.begin(grantA);
    await b.session.begin(grantB);

    const sentA: string[] = [];
    const sentB: string[] = [];
    await Promise.all([
      a.session.run(async (token) => {
        sentA.push(token);
        return { unauthorized: false, value: null };
      }),
      b.session.run(async (token) => {
        sentB.push(token);
        return { unauthorized: false, value: null };
      }),
    ]);
    expect(sentA).toEqual([grantA.accessToken]);
    expect(sentB).toEqual([grantB.accessToken]);

    a.clock.advance(900_000);
    b.clock.advance(900_000);
    const refreshA = a.session.accessToken();
    const refreshB = b.session.accessToken();
    expect(a.transport.received).toEqual([grantA.refreshToken]);
    expect(b.transport.received).toEqual([grantB.refreshToken]);
    const nextA = grant(900_000, 'a');
    const nextB = grant(900_000, 'b');
    b.transport.answer({ kind: 'granted', grant: nextB });
    a.transport.answer({ kind: 'granted', grant: nextA });
    await expect(refreshA).resolves.toBe(nextA.accessToken);
    await expect(refreshB).resolves.toBe(nextB.accessToken);
    expect(a.store.value).toBe(nextA.refreshToken);
    expect(b.store.value).toBe(nextB.refreshToken);
  });

  it('a refusal on one server leaves the other signed in', async () => {
    const registry = new SessionRegistry();
    const a = server(registry, 'server-a');
    const b = server(registry, 'server-b');
    await a.session.begin(grant(900_000, 'a'));
    const grantB = grant(900_000, 'b');
    await b.session.begin(grantB);
    a.clock.advance(900_000);
    const pending = a.session.accessToken();
    a.transport.answer({ kind: 'confirmation-required' });
    await expect(pending).rejects.toThrow('confirmation-required');
    expect(b.session.status()).toEqual({ status: 'signed-in' });
    await expect(b.session.accessToken()).resolves.toBe(grantB.accessToken);
    expect(b.store.value).toBe(grantB.refreshToken);
  });

  it("removing a server revokes only that server's tokens", async () => {
    const registry = new SessionRegistry();
    const a = server(registry, 'server-a');
    const b = server(registry, 'server-b');
    const grantA = grant(900_000, 'a');
    const grantB = grant(900_000, 'b');
    await a.session.begin(grantA);
    await b.session.begin(grantB);
    const disposed = vi.spyOn(a.session, 'dispose');
    await expect(registry.remove('server-a')).resolves.toEqual({ kind: 'revoked' });
    await settle();
    expect(disposed).toHaveBeenCalledTimes(1);
    expect(a.revocation.revoked).toEqual([{ accessToken: grantA.accessToken, refreshToken: grantA.refreshToken }]);
    expect(b.revocation.revoked).toEqual([]);
    expect(registry.get('server-a')).toBeUndefined();
    expect(registry.all()).toEqual([b.session]);
  });

  it('refuses a second session for the same server', () => {
    const registry = new SessionRegistry();
    server(registry, 'server-a');
    expect(() => server(registry, 'server-a')).toThrow('already exists');
  });

  it('reports a server it does not hold as not revoked', async () => {
    await expect(new SessionRegistry().remove('nowhere')).resolves.toEqual({ kind: 'not-revoked', cause: 'no-session', reason: 'no session for server nowhere' });
  });
});
