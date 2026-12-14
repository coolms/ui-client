import { describe, expect, it } from 'vitest';
import {
    FALLBACK_LIFETIME_MS,
    UnexpectedAnswerError,
    WRONG_INTERFACE,
    grantOf,
    problemType,
    refreshOutcomeOf,
    refreshOver,
    retryAfterMs,
    revocationOver,
    type Answer,
    type SessionHttp,
} from './transport.js';

const DATE = 'Thu, 24 Sep 2026 14:44:25 GMT';
const TOKENS = { accessToken: 'a'.repeat(64), refreshToken: 'b'.repeat(64), expiresAt: '2026-09-24T17:59:25+03:00', tokenType: 'Bearer' };

function answer(status: number, body: unknown = null, headers: Record<string, string> = {}): Answer {
    const named = new Map(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
    return { status, body, headers: { get: (name) => named.get(name.toLowerCase()) ?? null } };
}

function recorded(reply: () => Answer) {
    const requests: { path: string; body: unknown; headers: Readonly<Record<string, string>> }[] = [];
    const http: SessionHttp = {
        post: async (path, body, headers = {}) => {
            requests.push({ path, body, headers });
            return reply();
        },
    };
    return { http, requests };
}

describe('a grant from a token answer', () => {
    it("carries the server's word that the password must change first, and only a true one", () => {
        expect(grantOf(answer(200, { ...TOKENS, passwordChangeRequired: true })).passwordChangeRequired).toBe(true);
        expect(grantOf(answer(200, { ...TOKENS, passwordChangeRequired: false }))).not.toHaveProperty('passwordChangeRequired');
        expect(grantOf(answer(200, { ...TOKENS, passwordChangeRequired: 'yes' }))).not.toHaveProperty('passwordChangeRequired');
    });

    it("takes the lifetime from expiresAt and the Date header, both on the server's clock", () => {
        expect(grantOf(answer(201, TOKENS, { Date: DATE }))).toEqual({ accessToken: TOKENS.accessToken, refreshToken: TOKENS.refreshToken, lifetimeMs: 900_000 });
    });

    it("prefers the server's stated expires_in", () => {
        expect(grantOf(answer(201, { ...TOKENS, expires_in: 600 }, { Date: DATE })).lifetimeMs).toBe(600_000);
        expect(grantOf(answer(201, { ...TOKENS, expires_in: 600 })).lifetimeMs).toBe(600_000);
    });

    it.each([0, -5, Number.NaN, null])('ignores an expires_in of %j and measures from the server times instead', (value) => {
        expect(grantOf(answer(201, { ...TOKENS, expires_in: value }, { Date: DATE })).lifetimeMs).toBe(900_000);
    });

    it('falls back to a short lifetime when the Date header is missing, never to the device clock', () => {
        expect(grantOf(answer(201, TOKENS)).lifetimeMs).toBe(FALLBACK_LIFETIME_MS);
    });

    it('refuses a token answer without both tokens', () => {
        expect(() => grantOf(answer(201, { accessToken: 'a', refreshToken: null }))).toThrow(UnexpectedAnswerError);
        expect(() => grantOf(answer(201))).toThrow(UnexpectedAnswerError);
    });
});

describe('Retry-After', () => {
    it.each([
        [{ 'Retry-After': '30' }, 30_000],
        [{ 'Retry-After': 'Thu, 24 Sep 2026 14:45:25 GMT', Date: DATE }, 60_000],
        [{ 'Retry-After': 'Thu, 24 Sep 2026 14:45:25 GMT' }, null],
        [{}, null],
        [{ 'Retry-After': 'soon' }, null],
    ])('%j -> %s', (headers, expected) => {
        expect(retryAfterMs(answer(429, {}, headers).headers)).toBe(expected);
    });
});

describe("what a refresh's answer means", () => {
    it('401 is rejected, or a confirmation by its type', () => {
        expect(refreshOutcomeOf(answer(401, {}))).toEqual({ kind: 'rejected' });
        expect(refreshOutcomeOf(answer(401, { type: '/errors/confirmation-required', status: 401 }))).toEqual({ kind: 'confirmation-required' });
        expect(refreshOutcomeOf(answer(401, { type: '/errors/session-expired', status: 401 }))).toEqual({ kind: 'rejected' });
    });

    it.each([
        ['the confirmation type', { type: '/errors/confirmation-required', status: 403 }, { kind: 'confirmation-required' }],
        ['the audience type', { type: '/errors/identity/audience-not-granted', status: 403 }, { kind: 'audience-not-granted' }],
        ['the type asking for tokens that name the application', { type: '/errors/identity/audience-required', status: 403 }, { kind: 'audience-required' }],
        ['a type this client does not know', { type: '/errors/403', status: 403 }, { kind: 'refused' }],
        ['the wrong interface, which is no refresh answer', { type: WRONG_INTERFACE, status: 403 }, { kind: 'refused' }],
        ['no body', null, { kind: 'refused' }],
    ])('a 403 is read by %s', (_name, body, expected) => {
        expect(refreshOutcomeOf(answer(403, body))).toEqual(expected);
    });

    it('429 carries Retry-After', () => {
        expect(refreshOutcomeOf(answer(429, {}, { 'Retry-After': '12' }))).toEqual({ kind: 'rate-limited', retryAfterMs: 12_000 });
    });

    it('201 is a grant', () => {
        expect(refreshOutcomeOf(answer(201, TOKENS, { Date: DATE }))).toEqual({
            kind: 'granted',
            grant: { accessToken: TOKENS.accessToken, refreshToken: TOKENS.refreshToken, lifetimeMs: 900_000 },
        });
    });

    it.each([400, 404, 422])('%s is a failure of the call, not a verdict on the session', (status) => {
        expect(() => refreshOutcomeOf(answer(status, {}))).toThrow(UnexpectedAnswerError);
    });

    it.each([500, 502, 504])('%s is the server unavailable, to be tried again, never a sign-out', (status) => {
        expect(refreshOutcomeOf(answer(status, {}))).toEqual({ kind: 'unavailable', retryAfterMs: null });
    });

    it('reads Retry-After on a 503, as a land answers', () => {
        expect(refreshOutcomeOf(answer(503, {}, { 'Retry-After': '30' }))).toEqual({ kind: 'unavailable', retryAfterMs: 30_000 });
    });

    it('reads a problem type only from a problem document', () => {
        expect(problemType({ type: '/errors/x' })).toBe('/errors/x');
        expect(problemType({ type: 3 })).toBeNull();
        expect(problemType('x')).toBeNull();
        expect(problemType(null)).toBeNull();
    });
});

describe('the calls', () => {
    it('refresh posts the refresh token to /api/v1/auth/refresh, with no Authorization', async () => {
        const { http, requests } = recorded(() => answer(201, TOKENS, { Date: DATE }));
        expect((await refreshOver(http).refresh('r'.repeat(64))).kind).toBe('granted');
        expect(requests).toEqual([{ path: '/api/v1/auth/refresh', body: { refreshToken: 'r'.repeat(64) }, headers: {} }]);
    });

    it('logout reports revoked only on 204, and is not sent without an access token', async () => {
        const ok = recorded(() => answer(204));
        await expect(revocationOver(ok.http).revoke({ accessToken: 'a'.repeat(64), refreshToken: 'b'.repeat(64) })).resolves.toEqual({ kind: 'revoked' });
        expect(ok.requests).toEqual([
            { path: '/api/v1/auth/logout', body: { refreshToken: 'b'.repeat(64), tokenType: 'Bearer' }, headers: { Authorization: 'Bearer ' + 'a'.repeat(64) } },
        ]);

        const refused = recorded(() => answer(401, { type: '/errors/401', status: 401 }));
        await expect(revocationOver(refused.http).revoke({ accessToken: 'c'.repeat(64), refreshToken: 'b'.repeat(64) })).resolves.toEqual({
            kind: 'not-revoked',
            cause: 'refused',
            reason: 'logout answered 401',
        });

        const without = recorded(() => answer(204));
        await expect(revocationOver(without.http).revoke({ accessToken: null, refreshToken: 'b'.repeat(64) })).resolves.toEqual({
            kind: 'not-revoked',
            cause: 'unreached',
            reason: 'no access token to sign out with',
        });
        expect(without.requests).toHaveLength(0);
    });
});
