/**
 * The short field a message, a quick reply or a comment is written in: which formatting it offers, what turns into
 * formatting as one types, and where its buttons stand. No DOM, no editor and no framework: a wrapper hands in what it
 * measured and what is selected, and draws and does what this answers; the web's field and the phone app's follow it alike.
 */

/** One kind of formatting the field offers, as its button shows it. */
export interface ShortTool {
    /** The mark or block it is, as the document schema names it. */
    readonly id: ShortToolId;
    /** Its name in English; a host with other languages translates by the id. */
    readonly label: string;
    readonly icon: string;
    /** `mark` is put on words, `block` on whole lines. */
    readonly kind: 'mark' | 'block';
    /** The keys that do the same, as `editor-actions` writes them. */
    readonly keys?: string;
}

export type ShortToolId = 'bold' | 'italic' | 'strike' | 'link' | 'code' | 'bulletList' | 'orderedList' | 'blockquote';

/** Every tool of the field in its order: what is put on words first, then the lines. */
export const SHORT_TOOLS: readonly ShortTool[] = [
    { id: 'bold', label: 'Bold', icon: 'bi-type-bold', kind: 'mark', keys: 'Mod+B' },
    { id: 'italic', label: 'Italic', icon: 'bi-type-italic', kind: 'mark', keys: 'Mod+I' },
    { id: 'strike', label: 'Strikethrough', icon: 'bi-type-strikethrough', kind: 'mark', keys: 'Mod+Shift+S' },
    { id: 'link', label: 'Link', icon: 'bi-link-45deg', kind: 'mark' },
    { id: 'code', label: 'Code', icon: 'bi-code', kind: 'mark', keys: 'Mod+E' },
    { id: 'bulletList', label: 'Bulleted list', icon: 'bi-list-ul', kind: 'block', keys: 'Mod+Shift+8' },
    { id: 'orderedList', label: 'Numbered list', icon: 'bi-list-ol', kind: 'block', keys: 'Mod+Shift+7' },
    { id: 'blockquote', label: 'Quote', icon: 'bi-quote', kind: 'block', keys: 'Mod+Shift+B' },
];

/** The tools for what the server lets a text of this kind hold; one it does not list is not offered. */
export function shortTools(allowed: readonly string[]): readonly ShortTool[] {
    return SHORT_TOOLS.filter((tool) => allowed.includes(tool.id));
}

/** What typing turned into formatting. */
export interface TypedFormat {
    readonly id: ShortToolId;
    readonly kind: ShortTool['kind'];
    /** Where the typed signs begin in the line; they end at its end, where the cursor is. */
    readonly from: number;
    /** The words that stay, without the signs; empty for a line that begins a list or a quote. */
    readonly text: string;
}

/**
 * What stands before an opening sign: nothing, a space, an opening bracket or quotation mark, or a dash. After anything
 * else the sign belongs to what is typed: 2*3*4, snake_case_name, an address, a path. A hyphen counts only where a word
 * could begin, since addresses have it inside.
 */
const BEFORE = String.raw`(?:^|[\s\p{Ps}\p{Pi}"'\u2013\u2014]|(?:^|\s)-)`;
/** The words between two signs: no space just inside either of them. */
const between = (sign: string): string => String.raw`([^${sign}\s](?:[^${sign}\n]*[^${sign}\s])?)`;

/** One asterisk on each side is bold, as messengers have it; two are bold too, for whoever is used to them. */
const MARKS: readonly { readonly id: ShortToolId; readonly find: RegExp; readonly sign: number }[] = [
    { id: 'bold', find: new RegExp(String.raw`${BEFORE}\*\*${between('*')}\*\*$`, 'u'), sign: 2 },
    { id: 'bold', find: new RegExp(String.raw`${BEFORE}\*${between('*')}\*$`, 'u'), sign: 1 },
    { id: 'italic', find: new RegExp(String.raw`${BEFORE}_${between('_')}_$`, 'u'), sign: 1 },
    { id: 'strike', find: new RegExp(String.raw`${BEFORE}~~${between('~')}~~$`, 'u'), sign: 2 },
    { id: 'code', find: new RegExp(String.raw`${BEFORE}\x60${between(String.raw`\x60`)}\x60$`, 'u'), sign: 1 },
];
const BLOCKS: readonly { readonly id: ShortToolId; readonly find: RegExp }[] = [
    { id: 'bulletList', find: /^[-*] $/ },
    { id: 'orderedList', find: /^1[.)] $/ },
    { id: 'blockquote', find: /^> $/ },
];

/**
 * What the line, up to the cursor and with the sign just typed, turns into; null while it stays as it is. `allowed` is
 * what the server lets the text hold. Asked after a sign was typed, never on a paste: pasted text stays as it was.
 * The wrapper does not ask inside words that are code already, and one step back (Ctrl+Z) gives the typed signs back.
 */
export function typedFormat(line: string, allowed: readonly string[]): TypedFormat | null {
    for (const { id, find } of BLOCKS) {
        if (allowed.includes(id) && find.test(line)) return { id, kind: 'block', from: 0, text: '' };
    }
    for (const { id, find, sign } of MARKS) {
        const text = allowed.includes(id) ? find.exec(line)?.[1] : undefined;
        if (text !== undefined) return { id, kind: 'mark', from: line.length - text.length - 2 * sign, text };
    }
    return null;
}

/** The width in px under which the field is a narrow one. */
export const SHORT_FIELD_NARROW = 480;

export interface ShortFieldSeen {
    /** The field's own width, as its wrapper measured it. */
    readonly width: number;
    /**
     * A phone or tablet: its own Copy and Paste menu stands over a selection, whatever the width. The wrapper asks for the
     * pointer in use, `(pointer: coarse)`, not for a touch screen: a laptop that has one and a mouse is a wide field.
     */
    readonly touch?: boolean;
    /** Some of the words are selected. */
    readonly selected: boolean;
    /** The person opened the row, to stay until it is closed. */
    readonly pinned: boolean;
    /** The text may have formatting at all; without it the field is a plain one. */
    readonly formatted?: boolean;
}

export interface ShortFieldShown {
    /**
     * Where the tools stand: `over` the selected words, in a `bar` over the field, in a row at the `keyboard` under the
     * field, or nowhere.
     */
    readonly tools: 'over' | 'bar' | 'keyboard' | null;
    /** What opens the row to stay: the "Aa" button in the field's row, or the "Formatting" entry of the attach menu. */
    readonly opener: 'button' | 'attach-entry' | null;
}

/**
 * Where the tools stand now. A wide field shows them over the selected words, and its "Aa" keeps them in a bar. A narrow
 * or a touched one never shows anything over a selection: its row stands between the field and the keyboard while words
 * are selected, and "Formatting" in the attach menu keeps it there. The tools never stand in two places at once.
 */
export function shortFieldShown({ width, touch = false, selected, pinned, formatted = true }: ShortFieldSeen): ShortFieldShown {
    if (!formatted) return { tools: null, opener: null };
    if (touch || width < SHORT_FIELD_NARROW) return { tools: pinned || selected ? 'keyboard' : null, opener: 'attach-entry' };
    return { tools: pinned ? 'bar' : selected ? 'over' : null, opener: 'button' };
}
