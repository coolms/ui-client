import { canSend, COMPOSER_MAX_ROWS, composerKey, composerRows } from './composer.js';

describe('composer: what a key does', () => {
    it('in a chat composer, Enter sends, Ctrl or Cmd with it too; Shift or Alt with it starts a new line', () => {
        expect(composerKey({ key: 'Enter' })).toBe('send');
        expect(composerKey({ key: 'Enter', mod: true })).toBe('send');
        expect(composerKey({ key: 'Enter', shift: true })).toBe('newline');
        expect(composerKey({ key: 'Enter', alt: true })).toBe('newline');
        // Ctrl or Cmd decides it, whatever else is held.
        expect(composerKey({ key: 'Enter', mod: true, shift: true })).toBe('send');
    });

    it('in a reply box, Enter starts a new line and only Ctrl or Cmd with it sends', () => {
        expect(composerKey({ key: 'Enter' }, false)).toBe('newline');
        expect(composerKey({ key: 'Enter', shift: true }, false)).toBe('newline');
        expect(composerKey({ key: 'Enter', mod: true }, false)).toBe('send');
    });

    it('never acts while an input method is composing, nor on any other key', () => {
        expect(composerKey({ key: 'Enter', isComposing: true })).toBe('ignore');
        expect(composerKey({ key: 'Enter', mod: true, isComposing: true })).toBe('ignore');
        expect(composerKey({ key: 'a' })).toBe('ignore');
        expect(composerKey({ key: 'NumpadEnter' })).toBe('ignore');
    });
});

describe('Enter by where the cursor is', () => {
    it.each(['list', 'code'] as const)('is a new line in a %s, in a chat as in a reply', (within) => {
        for (const enterSends of [true, false]) expect(composerKey({ key: 'Enter' }, enterSends, { within })).toBe('newline');
    });

    it('sends anywhere else in a chat, and is a new line in a reply', () => {
        for (const field of [{}, { within: null }, { within: null, touch: false }]) {
            expect(composerKey({ key: 'Enter' }, true, field)).toBe('send');
            expect(composerKey({ key: 'Enter' }, false, field)).toBe('newline');
        }
    });

    it('does not decide over Ctrl or Cmd, which always sends, nor over Shift, which is always a new line', () => {
        for (const within of ['list', 'code', null] as const) for (const enterSends of [true, false]) {
            expect(composerKey({ key: 'Enter', mod: true }, enterSends, { within })).toBe('send');
            expect(composerKey({ key: 'Enter', shift: true }, enterSends, { within })).toBe('newline');
        }
    });

    it('is always a new line under a finger: the button alone sends', () => {
        for (const within of ['list', 'code', null] as const) for (const mod of [true, false]) expect(composerKey({ key: 'Enter', mod }, true, { within, touch: true })).toBe('newline');
    });

    it('stays the composition\'s, wherever the cursor is', () => {
        for (const within of ['list', 'code', null] as const) expect(composerKey({ key: 'Enter', isComposing: true }, true, { within, touch: true })).toBe('ignore');
    });
});

describe('composer: whether Send is offered', () => {
    it('for text other than spaces, or a file with it', () => {
        expect(canSend({ text: 'Hello' })).toBe(true);
        expect(canSend({ text: '   \n ' })).toBe(false);
        expect(canSend({ text: '', attachments: 1 })).toBe(true);
        expect(canSend({ text: '' })).toBe(false);
    });

    it('never while a send of it is in flight, or a file of it is uploading or failed', () => {
        expect(canSend({ text: 'Hello', sending: true })).toBe(false);
        expect(canSend({ text: 'Hello', attachments: 1, holding: true })).toBe(false);
    });
});

describe('composer: how many rows the field takes', () => {
    const line = 20;

    it('as many as the content fills, at least one, growing to five and then scrolling', () => {
        expect(composerRows({ contentHeight: 20, lineHeight: line })).toEqual({ rows: 1, scrolls: false });
        expect(composerRows({ contentHeight: 0, lineHeight: line })).toEqual({ rows: 1, scrolls: false });
        expect(composerRows({ contentHeight: 60, lineHeight: line })).toEqual({ rows: 3, scrolls: false });
        expect(composerRows({ contentHeight: 100, lineHeight: line })).toEqual({ rows: COMPOSER_MAX_ROWS, scrolls: false });
        expect(composerRows({ contentHeight: 140, lineHeight: line })).toEqual({ rows: 5, scrolls: true });
    });

    it('counts the lines that wrap, from the measured height, and leaves the padding out', () => {
        // Two typed lines that wrap to four take four rows.
        expect(composerRows({ contentHeight: 96, lineHeight: line, padding: 16 })).toEqual({ rows: 4, scrolls: false });
        // Under a pixel over is rounding, not another line: the measured height is whole pixels, a line's need not be.
        expect(composerRows({ contentHeight: 40.4, lineHeight: line })).toEqual({ rows: 2, scrolls: false });
        expect(composerRows({ contentHeight: 41, lineHeight: line })).toEqual({ rows: 2, scrolls: false });
        expect(composerRows({ contentHeight: 21, lineHeight: 20.4 })).toEqual({ rows: 1, scrolls: false });
        expect(composerRows({ contentHeight: 41, lineHeight: 20.4 })).toEqual({ rows: 2, scrolls: false });
        expect(composerRows({ contentHeight: 58, lineHeight: 19.2 })).toEqual({ rows: 3, scrolls: false });
    });

    it('keeps to the bounds asked for, and to one row when it cannot measure', () => {
        expect(composerRows({ contentHeight: 20, lineHeight: line, min: 3, max: 8 })).toEqual({ rows: 3, scrolls: false });
        expect(composerRows({ contentHeight: 400, lineHeight: line, min: 3, max: 8 })).toEqual({ rows: 8, scrolls: true });
        expect(composerRows({ contentHeight: 80, lineHeight: 0 })).toEqual({ rows: 1, scrolls: false });
        expect(composerRows({ contentHeight: Number.NaN, lineHeight: line })).toEqual({ rows: 1, scrolls: false });
    });
});
