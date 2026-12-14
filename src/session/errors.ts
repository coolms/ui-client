export type SessionEndReason =
  | 'signed-out'
  | 'refresh-rejected'
  | 'confirmation-required'
  | 'access-rejected'
  | 'audience-not-granted'
  | 'no-stored-session';

/** The session has ended; a new sign-in is needed. */
export class SessionEndedError extends Error {
  readonly reason: SessionEndReason;

  constructor(reason: SessionEndReason) {
    super('session ended: ' + reason);
    this.name = 'SessionEndedError';
    this.reason = reason;
  }
}

/**
 * The account must change its password before anything else: the server refused the call and said why (`detail`, its
 * sentence) and which declared form changes it (`form`). The session stays signed in, with the same tokens.
 */
export class PasswordChangeRequiredError extends Error {
  readonly detail: string | null;
  readonly form: string | null;

  constructor(detail: string | null, form: string | null) {
    // Hosts route on the class; the message is the server's problem type, never shown.
    super('/errors/password-change-required');
    this.name = 'PasswordChangeRequiredError';
    this.detail = detail;
    this.form = form;
  }
}

/** The server asked for a pause; no request is sent before `retryAfterMs` has passed. */
export class RateLimitedError extends Error {
  readonly retryAfterMs: number;
  /** Whether the pause came from the server's Retry-After header rather than the default. */
  readonly stated: boolean;

  constructor(retryAfterMs: number, stated: boolean) {
    super('rate limited: retry after ' + String(Math.ceil(retryAfterMs / 1000)) + ' s');
    this.name = 'RateLimitedError';
    this.retryAfterMs = retryAfterMs;
    this.stated = stated;
  }
}

/**
 * The server could not refresh the session just now (a 5xx): the session stays, and no refresh is sent before
 * `retryAfterMs` has passed. The session tries again by itself then.
 */
export class ServerUnavailableError extends Error {
  readonly retryAfterMs: number;

  constructor(retryAfterMs: number) {
    super('server unavailable: retry after ' + String(Math.ceil(retryAfterMs / 1000)) + ' s');
    this.name = 'ServerUnavailableError';
    this.retryAfterMs = retryAfterMs;
  }
}
