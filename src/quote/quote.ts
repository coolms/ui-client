/**
 * Quoting a message, without a framework: which message a selection lies in (one, or none when it spans two), the
 * fragment it quotes (the selected words with their spaces collapsed, at most 500 characters, and only when they are in
 * that message's text), and what a quote shows (the fragment, marked when the original has changed so it no longer
 * holds it; the start of the whole message; or that the message was deleted). The host reads the selection and the
 * message's text, says the words, and sends the fragment as the server's `quotedText`.
 */

/** The most characters a quoted fragment carries. */
export const QUOTE_TEXT_MAX = 500;

/** A message's text as a quote compares it: every run of spaces, tabs and line breaks one space, none at the ends. */
export function quoteNormalized(text: string): string {
    return text.replace(/\s+/g, ' ').trim();
}

/**
 * The message a selection lies in: the one both its ends are in, or null when they are in two messages, or outside
 * any. The host passes the message each end of the selection is inside.
 */
export function selectionMessage(anchorMessageId: string | null, focusMessageId: string | null): string | null {
    return anchorMessageId !== null && anchorMessageId === focusMessageId ? anchorMessageId : null;
}

/**
 * The fragment a selection quotes from its message: the selected text with its spaces collapsed, cut to
 * {@link QUOTE_TEXT_MAX} characters; null when nothing is selected or the words are not in the message's text (the
 * server refuses a fragment the message does not hold).
 */
export function quotedFragment(selected: string, messageText: string): string | null {
    const fragment = quoteNormalized(selected).slice(0, QUOTE_TEXT_MAX).trim();
    if (fragment === '') {
        return null;
    }
    return quoteNormalized(messageText).includes(fragment) ? fragment : null;
}

/** A quote as the server answers it on a message. */
export interface QuoteAnswer {
    readonly messageId: string;
    readonly excerpt?: string | null;
    /** The quoted fragment; null or absent for a quote of the whole message. */
    readonly text?: string | null;
    readonly state?: 'ok' | 'edited' | 'deleted' | null;
    /** What older answers say instead of `state`. */
    readonly deleted?: boolean | null;
}

/** What a quote shows. */
export type QuoteView =
    | { readonly kind: 'deleted' }
    | { readonly kind: 'fragment'; readonly text: string; readonly edited: boolean }
    | { readonly kind: 'whole'; readonly excerpt: string };

/**
 * What a quote shows: that the message was deleted; the quoted fragment, marked `edited` when the original changed and
 * no longer holds it; or, for a quote of the whole message, its start.
 */
export function quoteView(quote: QuoteAnswer): QuoteView {
    if (quote.state === 'deleted' || (quote.state == null && quote.deleted === true)) {
        return { kind: 'deleted' };
    }
    const text = quote.text ?? null;
    if (text !== null && text !== '') {
        return { kind: 'fragment', text, edited: quote.state === 'edited' };
    }
    return { kind: 'whole', excerpt: quote.excerpt ?? '' };
}
