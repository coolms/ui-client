import {
    afterMediaError,
    createPlayback,
    gaveUp,
    PLAY_ERROR_WINDOW_MS,
    PLAY_RENEW_LEAD_MS,
    plays,
    renewed,
    renewIn,
    resumeAt,
    resumed,
    type PlaySource,
} from './playback.js';

const T0 = Date.parse('2026-12-13T12:00:00Z');

function source(over: Partial<PlaySource> = {}): PlaySource {
    return {
        shownAs: 'video',
        mimeType: 'video/mp4',
        playUrl: '/api/v1/vfs/play/n1?s=a',
        playUrlExpiresAt: '2026-12-13T12:15:00Z',
        ...over,
    };
}

describe('playback: a file plays from a URL that stops working', () => {
    it('plays an answer shown as video or audio with a URL, and nothing else', () => {
        expect(plays(source())).toBe(true);
        expect(plays(source({ shownAs: 'audio', mimeType: 'audio/mpeg' }))).toBe(true);
        expect(plays(source({ shownAs: 'file' }))).toBe(false);
        expect(plays(source({ playUrl: null }))).toBe(false);
        expect(plays(source({ playUrl: '' }))).toBe(false);
        expect(plays(null)).toBe(false);
        expect(createPlayback(source({ shownAs: 'file', playUrl: null })).failed).toBe(true);
        expect(createPlayback(source()).failed).toBe(false);
    });

    it('asks for a new URL a minute before the one in use expires, at once when that is past', () => {
        const state = createPlayback(source());
        expect(renewIn(state, T0)).toBe(15 * 60_000 - PLAY_RENEW_LEAD_MS);
        expect(renewIn(state, T0 + 14 * 60_000)).toBe(0);
        expect(renewIn(state, T0 + 20 * 60_000)).toBe(0);
        expect(renewIn(state, T0, 0)).toBe(15 * 60_000);
    });

    it('has nothing to renew without a source that plays or a time it expires', () => {
        expect(renewIn(createPlayback(source({ playUrlExpiresAt: null })), T0)).toBeNull();
        expect(renewIn(createPlayback(source({ playUrlExpiresAt: 'soon' })), T0)).toBeNull();
        expect(renewIn(createPlayback(source({ shownAs: 'file' })), T0)).toBeNull();
        expect(renewIn(gaveUp(createPlayback(source())), T0)).toBeNull();
    });

    it('asks for a new URL after a media error, and gives up on an error soon after a new one', () => {
        let state = createPlayback(source());
        expect(afterMediaError(state, T0)).toBe('renew');
        state = renewed(state, source({ playUrl: '/api/v1/vfs/play/n1?s=b' }), { time: 42, playing: true }, T0);
        expect(afterMediaError(state, T0 + PLAY_ERROR_WINDOW_MS - 1)).toBe('give-up');
        expect(afterMediaError(state, T0 + PLAY_ERROR_WINDOW_MS)).toBe('renew');
        expect(afterMediaError(gaveUp(state), T0 + 60_000)).toBe('give-up');
    });

    it('resumes where it was after a new URL, playing again only if it was, within the duration', () => {
        let state = renewed(createPlayback(source()), source({ playUrl: '/b' }), { time: 42.5, playing: true }, T0);
        expect(state.source?.playUrl).toBe('/b');
        expect(resumeAt(state, 120)).toEqual({ time: 42.5, playing: true });
        expect(resumeAt(state, 30)).toEqual({ time: 30, playing: true });
        expect(resumeAt(state, Number.NaN)).toEqual({ time: 42.5, playing: true });
        state = resumed(state);
        expect(resumeAt(state, 120)).toBeNull();
        const paused = renewed(state, source({ playUrl: '/c' }), { time: 7, playing: false }, T0);
        expect(resumeAt(paused, 120)).toEqual({ time: 7, playing: false });
        expect(resumeAt(renewed(state, source(), { time: -3, playing: false }, T0), 120)).toEqual({ time: 0, playing: false });
    });

    it('gives up when a new answer no longer plays, and resumes nothing after giving up', () => {
        const state = renewed(createPlayback(source()), source({ shownAs: 'file', playUrl: null }), { time: 9, playing: true }, T0);
        expect(state.failed).toBe(true);
        expect(resumeAt(state, 120)).toBeNull();
        const given = gaveUp(renewed(createPlayback(source()), source(), { time: 9, playing: true }, T0));
        expect(given.failed).toBe(true);
        expect(resumeAt(given, 120)).toBeNull();
        expect(gaveUp(given)).toBe(given);
    });
});
