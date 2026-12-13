import {
    QUOTE_TEXT_MAX,
    quotedFragment,
    quoteNormalized,
    quoteView,
    selectionMessage,
} from './quote.js';

describe('quote: a message, or the words selected in one', () => {
    it('reads text as a quote compares it: spaces, tabs and line breaks collapsed, none at the ends', () => {
        expect(quoteNormalized('  Let us meet\n\n at   ten\t ')).toBe('Let us meet at ten');
        expect(quoteNormalized('')).toBe('');
    });

    it('quotes only from a selection that lies in one message', () => {
        expect(selectionMessage('m1', 'm1')).toBe('m1');
        expect(selectionMessage('m1', 'm2')).toBeNull();
        expect(selectionMessage(null, 'm1')).toBeNull();
        expect(selectionMessage(null, null)).toBeNull();
    });

    it('quotes the selected words with their spaces collapsed, when the message holds them', () => {
        const message = 'Let us meet\nat ten, by the   river.';
        expect(quotedFragment(' meet\nat ten', message)).toBe('meet at ten');
        expect(quotedFragment('by the river', message)).toBe('by the river');
        expect(quotedFragment('at eleven', message), 'words the message does not hold').toBeNull();
        expect(quotedFragment('   ', message), 'nothing selected').toBeNull();
    });

    it('cuts a long selection to the most a fragment carries, still words the message holds', () => {
        const message = 'word '.repeat(300);
        const fragment = quotedFragment(message, message);
        expect(fragment?.length).toBeLessThanOrEqual(QUOTE_TEXT_MAX);
        expect(fragment?.endsWith(' ')).toBe(false);
        expect(quoteNormalized(message).includes(fragment ?? '#')).toBe(true);
    });

    it('shows a deleted message as deleted, whether the answer says so by state or by the older flag', () => {
        expect(quoteView({ messageId: 'm1', state: 'deleted', text: null, excerpt: null })).toEqual({ kind: 'deleted' });
        expect(quoteView({ messageId: 'm1', deleted: true, excerpt: null })).toEqual({ kind: 'deleted' });
        expect(quoteView({ messageId: 'm1', state: 'ok', deleted: true, excerpt: 'Hi' }), 'state wins over the flag')
            .toEqual({ kind: 'whole', excerpt: 'Hi' });
    });

    it('shows a quoted fragment, marked when the original no longer holds it, and the start of a whole message', () => {
        expect(quoteView({ messageId: 'm1', state: 'ok', text: 'at ten', excerpt: 'Let us meet at ten' }))
            .toEqual({ kind: 'fragment', text: 'at ten', edited: false });
        expect(quoteView({ messageId: 'm1', state: 'edited', text: 'at ten', excerpt: 'Let us meet at eleven' }))
            .toEqual({ kind: 'fragment', text: 'at ten', edited: true });
        expect(quoteView({ messageId: 'm1', state: 'ok', text: null, excerpt: 'Let us meet' }))
            .toEqual({ kind: 'whole', excerpt: 'Let us meet' });
        expect(quoteView({ messageId: 'm1', excerpt: 'Hello' }), 'an older answer').toEqual({ kind: 'whole', excerpt: 'Hello' });
    });
});
