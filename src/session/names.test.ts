import { SESSION_REFRESH_LOCK, SESSION_STORAGE_KEYS } from './names.js';

// These names are where every signed-in browser already keeps its sign-in: a rename signs everyone out, and two names
// for one lock let two tabs refresh at once. A change here must be a decision, not an edit.
describe("the sign-in's names in the browser", () => {
    it('keeps the token pair and the refresh token under the keys Workspace has always used', () => {
        expect(SESSION_STORAGE_KEYS).toEqual({ refreshToken: 'coolms-workspace.refresh-token', tokenPair: 'coolms-workspace.token-pair' });
    });

    it('refreshes under the lock name Workspace has always used', () => {
        expect(SESSION_REFRESH_LOCK).toBe('coolms-session-refresh:coolms-workspace.refresh-token');
    });
});
