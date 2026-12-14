/**
 * Where a browser keeps Workspace's sign-in, and the lock its tabs refresh under, as Workspace has kept them since its
 * first sign-in. Every page on Workspace's origin that shares the sign-in (Workspace itself, the editors page) uses
 * exactly these: a page with another key would not see the sign-in, and one with another lock name would refresh
 * beside the others and present a token already exchanged, which ends the sign-in. They never change; a spec holds them.
 */
export const SESSION_STORAGE_KEYS = {
    /** The refresh token alone, as the first sign-ins stored it. */
    refreshToken: 'coolms-workspace.refresh-token',
    /** The token pair shared by the tabs: refresh token, access token, and until when the access token is good. */
    tokenPair: 'coolms-workspace.token-pair',
} as const;

/** The Web Locks name the tabs take to refresh, one at a time across the origin. */
export const SESSION_REFRESH_LOCK = 'coolms-session-refresh:coolms-workspace.refresh-token';
