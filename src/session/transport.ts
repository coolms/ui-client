import { lifetimeFromServer, parseHttpDate } from './http-time.js';
import type { RefreshOutcome, RefreshTransport, Revocation, TokenGrant } from './ports.js';

/** The headers of an answer, read by name, case ignored (the platform's Headers is one). */
export interface AnswerHeaders {
    get(name: string): string | null;
}

/** An answer of the server, as the session reads it: its status, its headers, and its JSON body (null when none). */
export interface Answer {
    readonly status: number;
    readonly headers: AnswerHeaders;
    readonly body: unknown;
}

/**
 * How the session's calls reach the server: a JSON POST to a path of the API, with the headers given, answered with
 * the status, the headers and the parsed body. The host makes it from its own fetch; nothing of a platform is named.
 */
export interface SessionHttp {
    post(path: string, body: unknown, headers?: Readonly<Record<string, string>>): Promise<Answer>;
}

/** An answer the session's calls do not expect (a status they give no meaning, or a token answer without its tokens). */
export class UnexpectedAnswerError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = 'UnexpectedAnswerError';
        this.status = status;
    }
}

/** The lifetime used when the server states none and its clock cannot be read: one minute. */
export const FALLBACK_LIFETIME_MS = 60_000;

/** The problem type of an answer whose account must confirm an identifier first. */
export const CONFIRMATION_REQUIRED = '/errors/confirmation-required';
/**
 * The problem type of the server's entry check: the account may no longer enter the application on this server, at
 * sign-in, at refresh, or on any request of a session that can no longer enter. It is signed out there.
 */
export const AUDIENCE_NOT_GRANTED = '/errors/identity/audience-not-granted';
/**
 * The problem type of a sound token used on another interface's address (the admin's own trees, say): that call is
 * not this application's to make. The session stays; only that call is refused, as with any other 403.
 */
export const WRONG_INTERFACE = '/errors/identity/wrong-interface';
/**
 * The problem type a 403 carries at refresh, or from an endpoint of the application's own, when the tokens name no
 * application: they were issued before sign-ins named one. Signing in again issues tokens that do.
 */
export const AUDIENCE_REQUIRED = '/errors/identity/audience-required';

/** The `type` of a problem document, or null. */
export function problemType(body: unknown): string | null {
    if (body === null || typeof body !== 'object') return null;
    const type = (body as { type?: unknown }).type;
    return typeof type === 'string' ? type : null;
}

/** Retry-After in milliseconds: delta-seconds, or an HTTP-date measured against the answer's `Date`; null when absent. */
export function retryAfterMs(headers: AnswerHeaders): number | null {
    const value = headers.get('Retry-After')?.trim();
    if (!value) return null;
    if (/^\d+$/.test(value)) return Number(value) * 1000;
    const until = parseHttpDate(value);
    const now = parseHttpDate(headers.get('Date') ?? '');
    if (until === null || now === null) return null;
    return Math.max(0, until - now);
}

/**
 * A grant from a token answer. The lifetime is the server's stated `expires_in`; without it, `expiresAt` minus the
 * `Date` header, both on the server's clock; without those, the fallback. Without both tokens it is no grant.
 */
export function grantOf(answer: Answer): TokenGrant {
    const body = (answer.body ?? {}) as {
        readonly accessToken?: unknown;
        readonly refreshToken?: unknown;
        readonly expiresAt?: unknown;
        readonly expires_in?: unknown;
        readonly passwordChangeRequired?: unknown;
    };
    const { accessToken, refreshToken } = body;
    if (typeof accessToken !== 'string' || accessToken === '' || typeof refreshToken !== 'string' || refreshToken === '') {
        throw new UnexpectedAnswerError(answer.status, 'token response without both tokens');
    }
    const seconds = body.expires_in;
    const stated = typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
    const expiresAt = typeof body.expiresAt === 'string' ? body.expiresAt : null;
    const lifetime = stated ?? lifetimeFromServer(expiresAt, answer.headers.get('Date'));
    const grant = { accessToken, refreshToken, lifetimeMs: lifetime ?? FALLBACK_LIFETIME_MS };
    return body.passwordChangeRequired === true ? { ...grant, passwordChangeRequired: true } : grant;
}

/**
 * What a refresh's answer means. A 5xx (a land answers 503 with Retry-After) keeps the session: it is tried again,
 * never signed out. Any status the refresh gives no meaning is an UnexpectedAnswerError.
 */
export function refreshOutcomeOf(answer: Answer): RefreshOutcome {
    const type = problemType(answer.body);
    switch (answer.status) {
        case 200:
        case 201:
            return { kind: 'granted', grant: grantOf(answer) };
        case 401:
            // A token of an account with nothing confirmed is refused as such: the person confirms, rather than signs in.
            return type === CONFIRMATION_REQUIRED ? { kind: 'confirmation-required' } : { kind: 'rejected' };
        case 403:
            if (type === CONFIRMATION_REQUIRED) return { kind: 'confirmation-required' };
            if (type === AUDIENCE_NOT_GRANTED) return { kind: 'audience-not-granted' };
            return type === AUDIENCE_REQUIRED ? { kind: 'audience-required' } : { kind: 'refused' };
        case 429:
            return { kind: 'rate-limited', retryAfterMs: retryAfterMs(answer.headers) };
        default:
            if (answer.status >= 500 && answer.status <= 599) return { kind: 'unavailable', retryAfterMs: retryAfterMs(answer.headers) };
            throw new UnexpectedAnswerError(answer.status, `refresh answered ${String(answer.status)}`);
    }
}

/** Refresh over `POST /api/v1/auth/refresh`. */
export function refreshOver(http: SessionHttp): RefreshTransport {
    return {
        async refresh(refreshToken) {
            return refreshOutcomeOf(await http.post('/api/v1/auth/refresh', { refreshToken }));
        },
    };
}

/**
 * Revocation over `POST /api/v1/auth/logout`, a secured operation: `revoked` only on 204. Without an access token (a
 * session restored before it could refresh) nothing is sent, and it is not revoked.
 */
export function revocationOver(http: SessionHttp): Revocation {
    return {
        async revoke({ accessToken, refreshToken }) {
            if (!accessToken) return { kind: 'not-revoked', cause: 'unreached', reason: 'no access token to sign out with' };
            const answer = await http.post('/api/v1/auth/logout', { refreshToken, tokenType: 'Bearer' }, { Authorization: `Bearer ${accessToken}` });
            return answer.status === 204
                ? { kind: 'revoked' }
                : { kind: 'not-revoked', cause: 'refused', reason: `logout answered ${String(answer.status)}` };
        },
    };
}
