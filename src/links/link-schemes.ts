/**
 * Where a link a person wrote may lead: to an `http`, `https`, `mailto` or `tel` address, or to one with no scheme (a
 * path, an anchor, `//host`). Every other scheme is refused. The server's rule, `CoolMS\Core\Web\LinkSchemes` in
 * coolms/core, is the same one and has the same cases in its tests: a change here is a change there.
 *
 * An address is read at least as strictly as a browser reads it: ASCII whitespace and control characters do not count,
 * wherever they stand, and case does not matter. A caller that wants no address on another host refuses `//` itself.
 */
export const LINK_SCHEMES: readonly string[] = ['http', 'https', 'mailto', 'tel'];

/** The platform's URL parser (every browser has it; this package names no platform's types). */
declare const URL: (new (input: string) => { readonly href: string }) | undefined;

/** The scheme in lower case, or null when the address has none. */
export function linkScheme(address: string): string | null {
    const compact = address.replace(/[\x00-\x20\x7F]+/g, '');

    return /^([a-z][a-z0-9+.-]*):/i.exec(compact)?.[1].toLowerCase() ?? null;
}

/**
 * Whether a link may lead there. Ask it before an address from a person or a file becomes an `href` or is opened, and
 * about the very text that becomes the link: a no-break space before a scheme makes a path of it for a browser, and a
 * `trim()` after the question makes it that scheme again.
 */
export function linkMayLead(address: string): boolean {
    const scheme = linkScheme(address);

    return scheme === null || LINK_SCHEMES.includes(scheme);
}

/**
 * A whole address (one with an allowed scheme) as the browser opens it, so what a person is shown and what is opened
 * are the same: the parsing drops tabs and line breaks and writes a host in other letters as its `xn--` name. Null for
 * any other scheme, for an address that has none, and for what the browser cannot read.
 */
export function wholeLink(address: string): string | null {
    if (linkScheme(address) === null || !linkMayLead(address) || typeof URL !== 'function') {
        return null;
    }
    try {
        return new URL(address).href;
    } catch {
        return null;
    }
}
