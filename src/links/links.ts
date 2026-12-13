/**
 * How a link in a message is shown, without a framework: a link that shows its own address (one typed or pasted into
 * the text) is shown short when it is long: its host whole, then the start of its path, then an ellipsis. The whole
 * address stays the link's target, and the host is never cut and is the one the browser goes to, so where the link
 * goes can always be read. A link with words of its own shows its words; a mail address shows itself. Both chat
 * interfaces show addresses by this one rule.
 */

/** The most characters an address is shown in, the ellipsis included. */
export const LINK_SHOWN_MAX = 40;

const ELLIPSIS = '…';

/** The parts of an address the platform's WHATWG URL parser reads, the one the browser follows a link by. */
interface ReadAddress {
    readonly protocol: string;
    readonly host: string;
    readonly pathname: string;
    readonly search: string;
    readonly hash: string;
}

/**
 * The platform's URL parser (every browser has it; this package names no platform's types). Undefined where there is
 * none: an address is then shown whole, never short.
 */
declare const URL: (new (input: string) => ReadAddress) | undefined;

/**
 * An http(s) address as the browser reads it, so the host shown is the one a press goes to: after the last "@" of the
 * authority, with a backslash read as a path separator, tabs and line breaks dropped, lower case, and a host in another
 * script in its ASCII (punycode, `xn--`) form, so a look-alike of a known name never reads as that name. Null when it
 * is not one, or when the platform cannot read it.
 */
function readWebAddress(href: string): ReadAddress | null {
    if (typeof URL !== 'function') {
        return null;
    }
    try {
        const read = new URL(href);
        return (read.protocol === 'http:' || read.protocol === 'https:') && read.host !== '' ? read : null;
    } catch {
        return null;
    }
}

/**
 * Characters that are not seen, or that change how what follows them reads: controls, format characters (a
 * right-to-left override, a zero-width space) and the line and paragraph separators. Decoded into a path, they could
 * make it read as another address (`evil.example/%E2%80%AEmoc.elgoog` as "evil.example/google.com").
 */
const UNSEEN = /[\p{Cc}\p{Cf}\u2028\u2029]/u;

/**
 * A path as a person reads it: escapes of letters shown as the letters. One that cannot be read, or that would decode
 * to an unseen character, stays escaped as it is.
 */
function readablePath(path: string): string {
    try {
        const decoded = decodeURI(path);
        return UNSEEN.test(decoded) ? path : decoded;
    } catch {
        return path;
    }
}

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
 * that cannot be read as a web address (or a platform without a URL parser) shows the text as it is.
 */
export function shownLink(text: string, href: string, max: number = LINK_SHOWN_MAX): string {
    if (!showsOwnAddress(text, href)) {
        return text;
    }
    const read = readWebAddress(href);
    if (read === null) {
        return text;
    }
    const host = read.host;
    const rest = readablePath(`${read.pathname === '/' ? '' : read.pathname}${read.search}${read.hash}`);
    const whole = `${host}${rest}`;
    if (whole.length <= max) {
        return whole;
    }
    // The host stays whole, however long; the path gives way first, to at least its first character.
    const room = Math.max(1, max - host.length - ELLIPSIS.length);
    return `${host}${rest.slice(0, room)}${ELLIPSIS}`;
}
