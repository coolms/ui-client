/**
 * How a link in a message is shown, without a framework: a link that shows its own address (one typed or pasted into
 * the text) is shown short when it is long: its host whole, then the start of its path, then an ellipsis. The whole
 * address stays the link's target, and the host is never cut, so where the link goes can always be read. A link with
 * words of its own shows its words; a mail address shows itself. Both chat interfaces show addresses by this one rule.
 */

/** The most characters an address is shown in, the ellipsis included. */
export const LINK_SHOWN_MAX = 40;

const ELLIPSIS = '…';

/** A web address: its authority (everything to the first `/`, `?` or `#`), and the rest. */
const WEB_ADDRESS = /^https?:\/\/([^/?#]*)(.*)$/is;

/**
 * Whether a link's text is its own address: the address itself, or the address without its scheme (`example.com/a`
 * for `https://example.com/a`), as an address written in a message is linked.
 */
export function showsOwnAddress(text: string, href: string): boolean {
    const shown = text.trim();
    if (shown === href) {
        return true;
    }
    const bare = href.replace(/^https?:\/\//i, '');
    return shown === bare || shown === bare.replace(/\/$/, '');
}

/**
 * The text a link is shown with: its own words when it has them; its address short when it shows its address and the
 * address is longer than `max` (host whole, the path's start, an ellipsis); otherwise the text as it is. An address
 * that cannot be read as a web address is shown as it is.
 */
export function shownLink(text: string, href: string, max: number = LINK_SHOWN_MAX): string {
    if (!showsOwnAddress(text, href)) {
        return text;
    }
    const parts = WEB_ADDRESS.exec(href);
    if (parts === null) {
        return text;
    }
    // The host is what follows the last "@" of the authority: `https://bank.example@other.example/` goes to
    // other.example, and that is what is shown.
    const authority = parts[1] ?? '';
    const host = authority.slice(authority.lastIndexOf('@') + 1).toLowerCase();
    if (host === '') {
        return text;
    }
    const path = parts[2] ?? '';
    const rest = path === '/' ? '' : path;
    const whole = `${host}${rest}`;
    if (whole.length <= max) {
        return whole;
    }
    // The host stays whole, however long; the path gives way first, to at least its first character.
    const room = Math.max(1, max - host.length - ELLIPSIS.length);
    return `${host}${rest.slice(0, room)}${ELLIPSIS}`;
}
