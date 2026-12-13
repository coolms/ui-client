import { isImageFile, pastedFiles, type PastedFile, type PastedItem } from './paste.js';

const file = (name: string, type: string, size = 10): PastedFile => ({ name, type, size });
const item = (f: PastedFile | null, kind = 'file'): PastedItem => ({ kind, type: f?.type ?? 'text/plain', getAsFile: () => f });

describe('paste: the files a paste carries', () => {
    it('reads a screenshot from the items when files is empty', () => {
        const shot = file('image.png', 'image/png');
        expect(pastedFiles({ files: [], items: [item(shot)] })).toEqual([shot]);
    });

    it('reads the files list, and drops the same file given again in the items', () => {
        const a = file('a.png', 'image/png', 3);
        const again = file('a.png', 'image/png', 3);
        const b = file('b.pdf', 'application/pdf', 7);
        expect(pastedFiles({ files: [a, b], items: [item(again), item(b)] })).toEqual([a, b]);
    });

    it('carries no file for a text paste, so the field takes it as text', () => {
        expect(pastedFiles({ files: [], items: [item(null, 'string')] })).toEqual([]);
        expect(pastedFiles(null)).toEqual([]);
        expect(pastedFiles({})).toEqual([]);
    });

    it('skips an item that says file but gives none', () => {
        expect(pastedFiles({ items: [item(null)] })).toEqual([]);
    });
});

describe('paste: images', () => {
    it('knows an image by its type, from a file or an attachment', () => {
        expect(isImageFile({ type: 'image/png' })).toBe(true);
        expect(isImageFile({ type: 'IMAGE/JPEG' })).toBe(true);
        expect(isImageFile({ mimeType: 'image/webp' })).toBe(true);
        expect(isImageFile({ type: 'application/pdf' })).toBe(false);
        expect(isImageFile({ mimeType: '' })).toBe(false);
    });
});
