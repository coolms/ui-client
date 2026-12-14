/** A monotonic clock in milliseconds, comparable only within one process. */
export interface MonotonicClock {
  now(): number;
}

/** Tokens granted by a server, with the access token's lifetime as the server stated it. */
export interface TokenGrant {
  /** Opaque; never decoded. */
  readonly accessToken: string;
  /** Opaque; never decoded. */
  readonly refreshToken: string;
  /** Lifetime of the access token in milliseconds, counted from the moment the grant was received. */
  readonly lifetimeMs: number;
  /**
   * The server says the account must change its password before anything else (sign-in and refresh answers). True:
   * show the declared password change before the workspace; the same tokens work once it succeeds.
   */
  readonly passwordChangeRequired?: boolean;
}

export type RefreshOutcome =
  | { readonly kind: 'granted'; readonly grant: TokenGrant }
  /** The server did not accept the refresh token (401). */
  | { readonly kind: 'rejected' }
  /** The account must confirm an identifier before a session may continue (a 403 of that type). */
  | { readonly kind: 'confirmation-required' }
  /** The account may no longer use this application on this server (a 403 of that type). */
  | { readonly kind: 'audience-not-granted' }
  /** The tokens name no application; a new sign-in issues ones that do (a 403 of that type). */
  | { readonly kind: 'audience-required' }
  /** A 403 of a type this client does not know. */
  | { readonly kind: 'refused' }
  /** Too many requests (429); `retryAfterMs` from the Retry-After header, or `null` when absent. */
  | { readonly kind: 'rate-limited'; readonly retryAfterMs: number | null }
  /** The server answered with a 5xx; `retryAfterMs` from the Retry-After header, or `null` when absent. */
  | { readonly kind: 'unavailable'; readonly retryAfterMs: number | null };

/**
 * Exchanges a refresh token for a new grant with one server.
 * Throws for transport failures (network, a status it does not know); those leave the session as it was.
 */
export interface RefreshTransport {
  refresh(refreshToken: string): Promise<RefreshOutcome>;
}

/** How the server confirms an identifier, as its confirmation-required answer states: a link to open, or a code to enter. */
export type ConfirmationMethod = 'link' | 'code';

export type SignInOutcome =
  | { readonly kind: 'signed-in'; readonly grant: TokenGrant }
  | { readonly kind: 'invalid-credentials' }
  /** The identifier must be confirmed first; `method` is how, as the server states it, or null when it does not. */
  | { readonly kind: 'confirmation-required'; readonly method: ConfirmationMethod | null }
  | { readonly kind: 'account-pending-deletion' }
  /** The account is not given this application on this server. */
  | { readonly kind: 'audience-not-granted' }
  /** A 403 with neither a type nor a header this client knows. */
  | { readonly kind: 'refused' }
  | { readonly kind: 'rate-limited'; readonly retryAfterMs: number | null }
  /** The server refused the request's content (400, 422); `fields` names the fields it cited. */
  | { readonly kind: 'invalid-request'; readonly fields: readonly string[] }
  | { readonly kind: 'unavailable'; readonly reason: string };

/** Password sign-in with one server. */
export interface PasswordSignIn {
  signIn(identifier: string, password: string): Promise<SignInOutcome>;
}

export interface SsoProvider {
  readonly id: string;
  readonly name: string;
}

/**
 * Single sign-on with one server: the system browser, PKCE, and a token grant at the end.
 * The whole exchange lives behind this interface.
 */
export interface SsoSignIn {
  providers(): Promise<readonly SsoProvider[]>;
  signIn(providerId: string): Promise<SignInOutcome>;
}

/**
 * Why the server did not confirm a sign-out, for the application to say: there was no session to end, the server
 * offers no sign-out, it answered without ending the session, or no answer came.
 */
export type RevocationCause = 'no-session' | 'unavailable' | 'refused' | 'unreached';

/** A sign-out as the server answered it. A `reason` is in words for a log or a details control; `cause` is for the screen. */
export type RevocationOutcome =
  | { readonly kind: 'revoked' }
  | { readonly kind: 'not-revoked'; readonly cause: RevocationCause; readonly reason: string };

/** Server-side revocation of a session's tokens. Reports `revoked` only when the server confirmed it. */
export interface Revocation {
  revoke(tokens: { readonly accessToken: string | null; readonly refreshToken: string }): Promise<RevocationOutcome>;
}

/** Persistent storage of one server's refresh token, e.g. the platform keystore under a per-server key. */
export interface TokenStore {
  load(): Promise<string | null>;
  save(refreshToken: string): Promise<void>;
  clear(): Promise<void>;
  /**
   * Where the store is shared (a browser's tabs), the whole pair as the last holder saved it, or null when it holds
   * none (nothing, or only a refresh token). The server keeps one live access token per sign-in, so the holders share
   * the pair rather than each refreshing for an access token of its own, which would revoke the others'.
   */
  loadShared?(): Promise<SharedGrant | null>;
  saveShared?(grant: SharedGrant): Promise<void>;
  /**
   * Tells `listener` when another holder changed the shared pair (a browser's `storage` event), so a session takes a
   * rotation at once instead of meeting a 401 first. Returns the function that stops telling it.
   */
  watchShared?(listener: () => void): () => void;
}

/** A pair as the holders of one store share it. */
export interface SharedGrant {
  readonly refreshToken: string;
  readonly accessToken: string;
  /** When the access token is to be refreshed, on the clock every holder reads alike (the session's `sharedClock`). */
  readonly validUntil: number;
}

/** SSO where the server offers none, or before the server supports it. */
export const ssoUnavailable: SsoSignIn = {
  providers: async () => [],
  signIn: async () => ({ kind: 'unavailable', reason: 'single sign-on is not available for this server' }),
};

/** Revocation where the server offers none; sign-out then reports `not-revoked`. */
export const revocationUnavailable: Revocation = {
  revoke: async () => ({ kind: 'not-revoked', cause: 'unavailable', reason: 'revocation is not available for this server' }),
};
