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

describe('Enter while the bar is open, and on a phone', () => {
    it('is a new line while the formatting bar is open, in a chat as in a reply, and Ctrl or Cmd sends', () => {
        for (const enterSends of [true, false]) {
            expect(composerKey({ key: 'Enter' }, enterSends, { barOpen: true })).toBe('newline');
            expect(composerKey({ key: 'Enter', mod: true }, enterSends, { barOpen: true })).toBe('send');
        }
    });

    it('is always a new line under a finger: the button alone sends', () => {
        for (const mod of [true, false]) expect(composerKey({ key: 'Enter', mod }, true, { touch: true })).toBe('newline');
    });

    it('stays the composition\'s, whatever the field', () => {
        expect(composerKey({ key: 'Enter', isComposing: true }, true, { barOpen: true, touch: true })).toBe('ignore');
    });

    it('answers as before with the bar closed and a mouse', () => {
        expect(composerKey({ key: 'Enter' }, true, { barOpen: false, touch: false })).toBe('send');
        expect(composerKey({ key: 'Enter' }, false, {})).toBe('newline');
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
