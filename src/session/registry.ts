import type { RevocationOutcome } from './ports.js';
import { Session, type SessionOptions } from './session.js';

/** One session per server, each with its own transport, store and revocation; nothing is shared. */
export class SessionRegistry {
  private readonly sessions = new Map<string, Session>();

  add(options: SessionOptions): Session {
    if (this.sessions.has(options.serverId)) {
      throw new Error('a session for server ' + options.serverId + ' already exists');
    }
    const session = new Session(options);
    this.sessions.set(options.serverId, session);
    return session;
  }

  get(serverId: string): Session | undefined {
    return this.sessions.get(serverId);
  }

  all(): readonly Session[] {
    return [...this.sessions.values()];
  }

  /** Signs the server's session out and forgets it; it stops listening to its store. */
  async remove(serverId: string): Promise<RevocationOutcome> {
    const session = this.sessions.get(serverId);
    if (session === undefined) {
      return { kind: 'not-revoked', cause: 'no-session', reason: 'no session for server ' + serverId };
    }
    this.sessions.delete(serverId);
    try {
      return await session.signOut();
    } finally {
      session.dispose();
    }
  }
}
