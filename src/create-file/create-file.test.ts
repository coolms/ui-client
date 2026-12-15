import { describe, expect, it } from 'vitest';
import {
    kindsThatOpen,
    chooseFormat,
    chooseKind,
    createFileDialog,
    createReady,
    createRequest,
    NAME_MAX,
    nameProblem,
    offersCreate,
    setOptions,
    shownExtension,
    typeName,
    type CreatableKind,
} from './create-file.js';

const DOCUMENT: CreatableKind = {
    kind: 'document',
    label: 'Document',
    icon: 'file-word',
    formats: [
        { format: 'docx', label: 'Word', extension: 'docx', extensionWhen: [{ option: 'template', extension: 'dotx' }] },
        { format: 'odt', label: 'OpenDocument', extension: 'odt' },
    ],
    defaultFormat: 'docx',
    options: { fields: [{ name: 'template', type: 'checkbox' }] },
    opensWith: { editor: 'document', viewer: 'docx' },
};
const IMAGE: CreatableKind = {
    kind: 'image',
    label: 'Image',
    icon: 'file-image',
    formats: [{ format: 'png', label: 'PNG', extension: 'png' }, { format: 'jpeg', label: 'JPEG', extension: 'jpg' }],
    defaultFormat: 'png',
    options: { items: [{ alias: 'width' }, { alias: 'height' }] },
    optionValues: { width: 1200, height: 800 },
    opensWith: { editor: 'image', viewer: 'image' },
};

describe('creating a file in a folder', () => {
    it('opens on the first kind in its default format, and an empty answer offers nothing to create', () => {
        const s = createFileDialog('/home/a/docs', [DOCUMENT, IMAGE]);
        expect([s.kind, s.format, shownExtension(s)]).toEqual(['document', 'docx', 'docx']);
        expect(offersCreate(s)).toBe(true);
        const none = createFileDialog('/home/a/docs', []);
        expect(offersCreate(none)).toBe(false);
        expect(shownExtension(none)).toBeNull();
    });

    it('the extension follows the format, and Template turns .docx into .dotx', () => {
        let s = createFileDialog('/f', [DOCUMENT]);
        s = setOptions(s, { template: true });
        expect(shownExtension(s)).toBe('dotx');
        s = setOptions(s, { template: false });
        expect(shownExtension(s)).toBe('docx');
        s = chooseFormat(setOptions(s, { template: true }), 'odt');
        expect(shownExtension(s)).toBe('odt');
        expect(chooseFormat(s, 'pdf').format).toBe('odt');
    });

    it('another kind starts in its own default format, its options at its own first values', () => {
        const s = chooseKind(setOptions(createFileDialog('/f', [DOCUMENT, IMAGE]), { template: true }), 'image');
        expect([s.kind, s.format, shownExtension(s)]).toEqual(['image', 'png', 'png']);
        expect(s.options).toEqual({ width: 1200, height: 800 });
        expect(createFileDialog('/media', [IMAGE]).options).toEqual({ width: 1200, height: 800 });
        expect(chooseKind(s, 'video')).toBe(s);
    });

    it('an extension cannot be typed: one this kind creates is taken off, another stays part of the name', () => {
        let s = createFileDialog('/f', [DOCUMENT]);
        expect(typeName(s, 'report.docx').name).toBe('report');
        expect(typeName(s, 'report.DOTX').name).toBe('report');
        expect(typeName(s, 'report.docx.docx').name).toBe('report');
        expect(typeName(s, 'notes.txt.docx').name).toBe('notes.txt');
        expect(typeName(s, 'version 1.2').name).toBe('version 1.2');
        s = typeName(s, 'notes.txt');
        expect(s.name).toBe('notes.txt');
    });

    it('a name says which rule it breaks (the host words it), and Create waits for a usable name', () => {
        let s = createFileDialog('/f', [DOCUMENT]);
        expect(createReady(s)).toBe(false);
        expect(nameProblem(typeName(s, 'a/b'))).toBe('forbidden-character');
        for (const c of ['\\', ':', '*', '?', '"', '<', '>', '|']) expect(nameProblem(typeName(s, `a${c}b`))).toBe('forbidden-character');
        expect(nameProblem(typeName(s, 'a\u0007b'))).toBe('control-character');
        expect(nameProblem(typeName(s, 'a..b'))).toBe('dots');
        expect(nameProblem(typeName(s, '..'))).toBe('leading-dot');
        expect(nameProblem(typeName(s, '.a..b'))).toBe('leading-dot');
        expect(nameProblem(typeName(s, 'a..b/c'))).toBe('dots');
        // As the server refuses today (two dots in a row anywhere), so Create is never ready for a name it refuses.
        expect(nameProblem(typeName(s, 'Notes... draft'))).toBe('dots');
        expect(nameProblem(typeName(s, '😀'.repeat(NAME_MAX)))).toBeNull();
        expect(nameProblem(typeName(s, 'x'.repeat(NAME_MAX + 1)))).toBe('too-long');
        expect(nameProblem(typeName(s, 'x'.repeat(NAME_MAX)))).toBeNull();
        expect(nameProblem(typeName(s, '.hidden'))).toBe('leading-dot');
        expect(createReady(typeName(s, '.hidden'))).toBe(false);
        s = typeName(s, '  Sales contract ');
        expect(nameProblem(s)).toBeNull();
        expect(createReady(s)).toBe(true);
    });

    it('the request carries the kind, the format, the name without its extension and the options', () => {
        const s = setOptions(typeName(createFileDialog('/home/a/docs', [DOCUMENT]), ' Sales contract.docx '), { template: true });
        expect(createRequest(s)).toEqual({
            folder: '/home/a/docs',
            kind: 'document',
            format: 'docx',
            name: 'Sales contract',
            options: { template: true },
        });
        expect(createRequest(createFileDialog('/f', [DOCUMENT]))).toBeNull();
    });
});

describe('the kinds a host offers: only those that open where they are made', () => {
    const kind = (id: string, editor: string | null, viewer: string | null = null) => ({ kind: id, opensWith: { editor, viewer } });
    const server = [kind('document.word', 'word'), kind('document.spreadsheet', 'spreadsheet'), kind('text', 'code'), kind('image', 'image'), kind('document.presentation', null, 'pptx')];

    it("keeps every kind whose editor the host has, in the server's order", () => {
        const admin = new Set(['word', 'spreadsheet', 'code', 'image']);
        expect(kindsThatOpen(server, (e) => admin.has(e)).map((k) => k.kind)).toEqual(['document.word', 'document.spreadsheet', 'text', 'image']);
    });

    it('leaves out a kind whose editor the host lacks, and one with only a viewer', () => {
        expect(kindsThatOpen(server, (e) => e === 'spreadsheet').map((k) => k.kind)).toEqual(['document.spreadsheet']);
        expect(kindsThatOpen(server, () => false)).toEqual([]);
        expect(kindsThatOpen([kind('document.presentation', null, 'pptx')], () => true)).toEqual([]);
    });
});

