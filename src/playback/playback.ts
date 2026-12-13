/**
 * Playing a file from a URL that stops working, without a framework: whether the server's answer plays, when to ask
 * for a new URL (a minute before the one in use expires), what a media error leads to (a new URL once; an error soon
 * after a new URL means the file does not play, and it is offered as a file), and where playing resumes once the new
 * URL is in the media element (the same time, playing again if it was). The host asks the server, sets the element's
 * source and holds the timer; this holds no timer itself.
 */

/** How the server says a file may be shown: played inline as video or audio, or handed over as a file. */
export type ShownAs = 'video' | 'audio' | 'file';

/** The server's answer for a file: how it may be shown, its type, and a URL that plays it until it expires. */
export interface PlaySource {
    readonly shownAs: ShownAs;
    readonly mimeType: string | null;
    readonly playUrl: string | null;
    /** When the URL stops working, as an ISO 8601 time; null when it has none. */
    readonly playUrlExpiresAt: string | null;
}

/** Where the media element was, in seconds, and whether it was playing. */
export interface PlayPosition {
    readonly time: number;
    readonly playing: boolean;
}

/** The source in use, when it came by renewal (ms), where to resume after it, and whether playing has given up. */
export interface PlaybackState {
    readonly source: PlaySource | null;
    readonly renewedAt: number | null;
    readonly resume: PlayPosition | null;
    readonly failed: boolean;
}

/** What a media error leads to. */
export type MediaErrorStep = 'renew' | 'give-up';

/** How long before a URL expires a new one is asked for. */
export const PLAY_RENEW_LEAD_MS = 60_000;

/** A media error this soon after a new URL means the file does not play. */
export const PLAY_ERROR_WINDOW_MS = 10_000;

/** Whether this answer plays: shown as video or audio, with a URL. */
export function plays(source: PlaySource | null): boolean {
    return source !== null && source.shownAs !== 'file' && source.playUrl !== null && source.playUrl !== '';
}

export function createPlayback(source: PlaySource | null): PlaybackState {
    return { source, renewedAt: null, resume: null, failed: !plays(source) };
}

/**
 * How long from now (ms) until a new URL is asked for: `lead` before the URL in use expires, 0 when that is past, and
 * null when there is nothing to renew (no source that plays, no expiry, or an expiry that does not read as a time).
 */
export function renewIn(state: PlaybackState, now: number, lead: number = PLAY_RENEW_LEAD_MS): number | null {
    if (state.failed || !plays(state.source) || state.source?.playUrlExpiresAt == null) {
        return null;
    }
    const expires = Date.parse(state.source.playUrlExpiresAt);
    if (Number.isNaN(expires)) {
        return null;
    }
    return Math.max(0, expires - lead - now);
}

/** The media element reported an error: ask for a new URL, unless one came within the window before it. */
export function afterMediaError(state: PlaybackState, now: number, window: number = PLAY_ERROR_WINDOW_MS): MediaErrorStep {
    if (state.failed || !plays(state.source)) {
        return 'give-up';
    }
    return state.renewedAt !== null && now - state.renewedAt < window ? 'give-up' : 'renew';
}

/**
 * A new answer arrived, asked for while the element was at `at`: it is the source from now on, and playing resumes
 * there. An answer that no longer plays (the file changed, or the person may no longer play it) gives up.
 */
export function renewed(state: PlaybackState, source: PlaySource, at: PlayPosition | null, now: number): PlaybackState {
    if (!plays(source)) {
        return { source, renewedAt: now, resume: null, failed: true };
    }
    return { source, renewedAt: now, resume: at ?? state.resume, failed: false };
}

/** Playing has given up (a renewal was refused, or the media element cannot play the type): the file is offered. */
export function gaveUp(state: PlaybackState): PlaybackState {
    return state.failed ? state : { ...state, resume: null, failed: true };
}

/**
 * Where to resume once the new URL's metadata has loaded: the time it was at, within the file's duration (any time when
 * the duration is not known), and whether to play; null when there is nothing to resume.
 */
export function resumeAt(state: PlaybackState, duration: number): PlayPosition | null {
    const at = state.resume;
    if (at === null || state.failed) {
        return null;
    }
    const time = Math.max(0, Number.isFinite(at.time) ? at.time : 0);
    return { time: Number.isFinite(duration) && duration > 0 ? Math.min(time, duration) : time, playing: at.playing };
}

/** The position has been restored: there is nothing more to resume. */
export function resumed(state: PlaybackState): PlaybackState {
    return state.resume === null ? state : { ...state, resume: null };
}
