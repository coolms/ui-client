import { linkMayLead, linkScheme, wholeLink } from './link-schemes.js';

declare const URL: new (input: string) => { readonly href: string };

// The same cases as the server's rule has (coolms/core, tests/Web/LinkSchemesTest.php).
const ALLOWED: readonly [string, string, string][] = [
    ['http', 'http://example.test/a', 'http'],
    ['https', 'https://example.test/a?b=c:d#e', 'https'],
    ['upper case', 'HTTPS://EXAMPLE.TEST', 'https'],
    ['mail', 'mailto:info@example.test', 'mailto'],
    ['telephone', 'tel:+15550100', 'tel'],
    ['a space before it', ' https://example.test', 'https'],
    ['no host', 'http:///a', 'http'],
];
const REFUSED: readonly [string, string, string][] = [
    ['a script', 'javascript:alert(1)', 'javascript'],
    ['mixed case', 'JaVaScRiPt:alert(1)', 'javascript'],
    ['a tab inside', 'java\tscript:alert(1)', 'javascript'],
    ['a line break inside', 'java\r\nscript:alert(1)', 'javascript'],
    ['a line break before the colon', 'javascript\n:alert(1)', 'javascript'],
    ['a null byte inside', 'java\0script:alert(1)', 'javascript'],
    ['control characters before it', '\x01\x1F javascript:alert(1)', 'javascript'],
    ['three slashes', 'javascript:///%0aalert(1)', 'javascript'],
    ['a port out of range', 'javascript://a:99999/%0aalert(1)', 'javascript'],
    ['the other script', 'vbscript:x', 'vbscript'],
    ['data', 'data:text/html,x', 'data'],
    ['a file', 'file:///etc/hosts', 'file'],
    ['a blob', 'blob:https://example.test/1', 'blob'],
    ['another program', 'ms-word:ofe|u|https://example.test/a.docx', 'ms-word'],
    ['a scheme with a plus, a dot and a hyphen', 'a1+b.c-d:x', 'a1+b.c-d'],
];
const WITHOUT_A_SCHEME: readonly [string, string][] = [
    ['nothing', ''],
    ['a path', '/about'],
    ['a relative path', 'about/team'],
    ['an anchor', '#hours'],
    ['a query', '?q=a:b'],
    ['a colon in a later segment', 'notes/a:2'],
    ['a colon after a slash', '/notes:2'],
    ['another host', '//example.test/a'],
    ['an encoded colon', 'javascript%3Aalert(1)'],
    ['a colon first', ':x'],
    ['a digit first', '1a:x'],
    ['a letter outside ASCII', String.fromCharCode(0x458) + 'avascript:x'],
];

describe('Where a link may lead', () => {
    it.each(ALLOWED)('there, %s', (_name, address, scheme) => {
        expect(linkScheme(address)).toBe(scheme);
        expect(linkMayLead(address)).toBe(true);
        expect(wholeLink(address)).toBe(new URL(address).href);
    });

    it.each(REFUSED)('not there, %s', (_name, address, scheme) => {
        expect(linkScheme(address)).toBe(scheme);
        expect(linkMayLead(address)).toBe(false);
        expect(wholeLink(address)).toBeNull();
    });

    it.each(WITHOUT_A_SCHEME)('there, though it is not a whole address: %s', (_name, address) => {
        expect(linkScheme(address)).toBeNull();
        expect(linkMayLead(address)).toBe(true);
        expect(wholeLink(address)).toBeNull();
    });

    it('reads a long address too', () => {
        expect(linkMayLead(' '.repeat(1_000_000) + 'javascript:x')).toBe(false);
        expect(linkMayLead('a\t'.repeat(1_000_000) + ':x')).toBe(false);
    });

    it('gives a whole address as the browser opens it, and none it cannot read', () => {
        expect(wholeLink('https://b' + String.fromCharCode(0xfc) + 'cher.example/a\tb')).toBe('https://xn--bcher-kva.example/ab');
        expect(wholeLink('https://a:99999/')).toBeNull();
        expect(wholeLink('ht\ntps://example.test/')).toBe('https://example.test/');
    });
});
