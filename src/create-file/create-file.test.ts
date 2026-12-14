import { describe, expect, it } from 'vitest';
import {
    chooseFormat,
    chooseKind,
    createFileDialog,
    createReady,
    createRequest,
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
    editor: 'document',
    viewer: null,
};
const IMAGE: CreatableKind = {
    kind: 'image',
    label: 'Image',
    icon: 'file-image',
    formats: [{ format: 'png', label: 'PNG', extension: 'png' }, { format: 'jpeg', label: 'JPEG', extension: 'jpg' }],
    defaultFormat: 'png',
    options: { fields: [{ name: 'width', type: 'number' }] },
    editor: 'image',
    viewer: null,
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

    it('another kind starts in its own default format with its options cleared', () => {
        const s = chooseKind(setOptions(createFileDialog('/f', [DOCUMENT, IMAGE]), { template: true }), 'image');
        expect([s.kind, s.format, shownExtension(s)]).toEqual(['image', 'png', 'png']);
        expect(s.options).toEqual({});
        expect(chooseKind(s, 'video')).toBe(s);
    });

    it('an extension cannot be typed: one this kind creates is taken off, another stays part of the name', () => {
        let s = createFileDialog('/f', [DOCUMENT]);
        expect(typeName(s, 'report.docx').name).toBe('report');
        expect(typeName(s, 'report.DOTX').name).toBe('report');
        expect(typeName(s, 'version 1.2').name).toBe('version 1.2');
        s = typeName(s, 'notes.txt');
        expect(s.name).toBe('notes.txt');
    });

    it('a name with a slash or a leading dot is refused in words, and Create waits for a usable name', () => {
        let s = createFileDialog('/f', [DOCUMENT]);
        expect(createReady(s)).toBe(false);
        expect(nameProblem(typeName(s, 'a/b'))).toBe('A name cannot hold a slash.');
        expect(nameProblem(typeName(s, '.hidden'))).toBe('A name cannot start with a dot.');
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
