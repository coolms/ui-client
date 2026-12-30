/**
 * Writing a message, without a framework: what a key in the field does, whether Send is offered, and how many rows the
 * field takes. A wrapper draws the field and its buttons, measures the field's content and sends; these decide.
 */

/** What a key in the field does: send the message, start a new line in it, or nothing of the composer's. */
export type ComposerKeyAction = 'send' | 'newline' | 'ignore';

export interface ComposerKeyInput {
    /** The key's name, as the browser gives it (`Enter`, `a`). */
    readonly key: string;
    readonly shift?: boolean;
    /** Ctrl, or Cmd on a Mac. */
    readonly mod?: boolean;
    /** Alt, or Option on a Mac. */
    readonly alt?: boolean;
    /**
     * An input method is composing (Chinese, Japanese, Korean...): the key belongs to the composition. A browser that
     * does not set `isComposing` reports the composing key as keyCode 229; the wrapper passes that as composing too.
     */
    readonly isComposing?: boolean;
}

/** How the field stands when the key comes. */
export interface ComposerFieldNow {
    /** What the cursor stands in, when Enter belongs to it: an item of a list, or a block of code. */
    readonly within?: 'list' | 'code' | null;
    /** The pointer in use is a finger, `(pointer: coarse)`. */
    readonly touch?: boolean;
}

/**
 * What a key in the field does. With `enterSends` (a chat composer, the default):
 *   Enter                      send
 *   Ctrl/Cmd+Enter             send, the same as Enter
 *   Shift+Enter, Alt+Enter     a new line
 * Without it (a reply written in a box, where Enter is a new line):
 *   Enter, Shift+Enter, Alt+Enter   a new line
 *   Ctrl/Cmd+Enter                  send
 * In an item of a list or a block of code (`within`) Enter is the text's own in both: it begins the next item, ends the list
 * at an empty one, or begins a new line of code. Whether a formatting bar is open changes nothing. On a phone or tablet
 * (`touch`) Enter is always a new line, and the button alone sends.
 * Any key while an input method is composing is the composition's, and any other key is the field's own typing:
 * `ignore`, which leaves the key to the browser. A new line is the field's own too; `newline` says it is not a send,
 * so the wrapper lets the browser insert it.
 */
export function composerKey(input: ComposerKeyInput, enterSends = true, field: ComposerFieldNow = {}): ComposerKeyAction {
    if (input.isComposing === true || input.key !== 'Enter') return 'ignore';
    if (field.touch === true) return 'newline';
    if (input.mod === true) return 'send';
    if (input.shift === true || input.alt === true) return 'newline';
    if (field.within === 'list' || field.within === 'code') return 'newline';
    return enterSends ? 'send' : 'newline';
}

export interface CanSendInput {
    /** What is written in the field. */
    readonly text: string;
    /** How many files go with it. */
    readonly attachments?: number;
    /** A send of this message is in flight: it is not sent twice. */
    readonly sending?: boolean;
    /** A file of it is still uploading, or failed and waits to be tried again or taken off. */
    readonly holding?: boolean;
}

/**
 * Whether Send is offered: there is text other than spaces, or a file goes with the message; no send of it is in
 * flight; and no file of it is still uploading or has failed. A phone's composer shows Send only while this holds.
 */
export function canSend({ text, attachments = 0, sending = false, holding = false }: CanSendInput): boolean {
    if (sending || holding) return false;
    return text.trim() !== '' || attachments > 0;
}

export interface ComposerRowsInput {
    /** The height the field's content takes, measured by the wrapper with the field at one row (its scrollHeight). */
    readonly contentHeight: number;
    /** One line's height in the field. */
    readonly lineHeight: number;
    /** The field's own padding, top and bottom together, inside the measured height. */
    readonly padding?: number;
    /** The fewest rows the field takes, even empty. */
    readonly min?: number;
    /** The most rows it grows to; past them it scrolls. */
    readonly max?: number;
}

/** The rows a chat field grows to before it scrolls. */
export const COMPOSER_MAX_ROWS = 5;

/**
 * How many rows the field takes for what is written, from its measured height (a count of line breaks would miss the
 * lines that wrap): as many as the content fills, at least `min` and at most `max`; past `max` the field scrolls.
 */
export function composerRows({ contentHeight, lineHeight, padding = 0, min = 1, max = COMPOSER_MAX_ROWS }: ComposerRowsInput): { readonly rows: number; readonly scrolls: boolean } {
    const floor = Math.max(1, Math.floor(min));
    const ceiling = Math.max(floor, Math.floor(max));
    if (!(lineHeight > 0) || !Number.isFinite(contentHeight)) return { rows: floor, scrolls: false };
    // Under a pixel over is the browser's rounding, not another line: the measured height is a whole number of pixels,
    // and a line's height need not be.
    const filled = Math.ceil((Math.max(0, contentHeight - padding) - 1) / lineHeight);
    return { rows: Math.min(ceiling, Math.max(floor, filled)), scrolls: filled > ceiling };
}
