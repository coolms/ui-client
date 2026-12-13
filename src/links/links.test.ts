import { describe, expect, it } from 'vitest';
import { LINK_SHOWN_MAX, shownLink, showsOwnAddress } from './links.js';

describe('a link shown in a message', () => {
    it('shows a short address whole, without its scheme or a lone slash', () => {
        expect(shownLink('https://example.com/', 'https://example.com/')).toBe('example.com');
        expect(shownLink('https://example.com/docs/a', 'https://example.com/docs/a')).toBe('example.com/docs/a');
        expect(shownLink('example.com/docs', 'https://example.com/docs')).toBe('example.com/docs');
    });

    it('shows a long address as its host whole, the start of its path and an ellipsis, within the limit', () => {
        const href = 'https://docs.example.com/guides/getting-started/installation?step=4#linux';
        const shown = shownLink(href, href);
        expect(shown).toBe('docs.example.com/guides/getting-started…');
        expect(shown.length).toBe(LINK_SHOWN_MAX);
    });

    it('never cuts the host: a long one is kept whole, with the path\'s first character', () => {
        const href = 'https://a-very-long-subdomain.of-an-even-longer-host.example.org/path/to/page';
        expect(shownLink(href, href)).toBe('a-very-long-subdomain.of-an-even-longer-host.example.org/…');
    });

    it('keeps a link\'s own words, a mail address and an address it cannot read', () => {
        const href = 'https://docs.example.com/guides/getting-started/installation?step=4';
        expect(shownLink('the installation guide', href)).toBe('the installation guide');
        expect(shownLink('ada@example.test', 'mailto:ada@example.test')).toBe('ada@example.test');
        expect(shownLink('not a url', 'not a url')).toBe('not a url');
    });

    it('shows the host a link goes to, never a name written before an "@"', () => {
        expect(shownLink('https://bank.example@other.example/login', 'https://bank.example@other.example/login')).toBe('other.example/login');
        expect(shownLink('https://Example.COM/A', 'https://Example.COM/A')).toBe('example.com/A');
    });

    it('takes a longer limit when given one', () => {
        const href = 'https://example.com/a/b/c/d/e/f/g/h';
        expect(shownLink(href, href, 20)).toBe('example.com/a/b/c/d…');
        expect(shownLink(href, href, 80)).toBe('example.com/a/b/c/d/e/f/g/h');
    });

    it('reads a link\'s text as its own address with or without its scheme and final slash', () => {
        expect(showsOwnAddress('https://example.com/a', 'https://example.com/a')).toBe(true);
        expect(showsOwnAddress('example.com/a', 'https://example.com/a')).toBe(true);
        expect(showsOwnAddress('example.com', 'http://example.com/')).toBe(true);
        expect(showsOwnAddress('Example', 'https://example.com/')).toBe(false);
    });
});
