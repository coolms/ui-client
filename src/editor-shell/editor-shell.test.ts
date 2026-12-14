import { describe, expect, it } from 'vitest';
import {
    acceptsFrameMessage,
    CANNOT_OPEN,
    changed,
    close,
    CONFLICT,
    DELETED,
    editorAddress,
    guardsLeaving,
    NO_EDITOR,
    NO_FILE,
    NOTHING_CHANGED,
    openEditor,
    parseEditorAddress,
    READ_ONLY,
    reloaded,
    resolveClose,
    resolveLeave,
    safeReturn,
    save,
    saveAndClose,
    saveAs,
    saveBlocked,
    saved,
    saveFailed,
    SAVING,
    SWITCH_TO_EDIT,
    switchMode,
    VIEWER_ONLY,
    type EditorFacts,
} from './editor-shell.js';

const ORIGIN = 'https://example.test';
const BASE = '/workspace/';
const EDITOR = '/workspace/edit/';

const ret = (value: string | null): string | null => safeReturn(value, ORIGIN, BASE, EDITOR);

const FACTS: EditorFacts = {
    path: '/home/u/Offer.docx',
    name: 'Offer.docx',
    rights: { read: true, write: true },
    opensWith: { editor: 'document', viewer: 'viewer' },
    version: 'v1',
};

describe('where Close may go', () => {
    it('accepts a same-origin path under the base, with its query and hash', () => {
        expect(ret('/workspace/drive/Projects?sort=name#row')).toBe('/workspace/drive/Projects?sort=name#row');
        expect(ret(`${ORIGIN}/workspace/documents/`)).toBe('/workspace/documents/');
    });

    it('compares the resolved path, so dot segments and their encoded form cannot climb out of the base', () => {
        expect(ret('/workspace/../admin/')).toBeNull();
        expect(ret('/workspace/%2e%2e/admin/')).toBeNull();
        expect(ret('/workspace/drive/../../admin')).toBeNull();
    });

    it('refuses another origin, a scheme, a backslash, a control character and credentials', () => {
        for (const value of [
            '//evil.test/workspace/', '/\\evil.test/workspace/', 'https://evil.test/workspace/', 'javascript:alert(1)',
            '/workspace/drive\t/x', '/workspace/drive\n/x', 'https://u:p@example.test/workspace/', '/admin/',
        ]) {
            expect(ret(value), value).toBeNull();
        }
    });

    it('refuses the editors page itself, so Close cannot loop, and nothing given means the default', () => {
        expect(ret('/workspace/edit/?path=/x')).toBeNull();
        expect(ret('/workspace/edit')).toBeNull();
        expect(ret(null)).toBeNull();
        expect(ret('')).toBeNull();
    });
});

describe('the page address', () => {
    it('reads the file, the framed drawing and a safe return; builds the same address back', () => {
        const href = editorAddress({ path: '/home/u/Offer.docx', dialog: true, returnTo: '/workspace/drive/' }, EDITOR);
        const read = parseEditorAddress(href, ORIGIN, BASE, EDITOR);
        expect(read).toEqual({
            kind: 'address',
            address: { path: '/home/u/Offer.docx', dialog: true, returnTo: '/workspace/drive/' },
        });
    });

    it('drops an unsafe return, keeping the file', () => {
        const read = parseEditorAddress('/workspace/edit/?path=/a.txt&return=//evil.test/', ORIGIN, BASE, EDITOR);
        expect(read).toEqual({ kind: 'address', address: { path: '/a.txt', dialog: false, returnTo: null } });
    });

    it('an address naming no file is refused with one sentence', () => {
        for (const href of ['/workspace/edit/', '/workspace/edit/?path=', '/workspace/edit/?path=relative.txt']) {
            expect(parseEditorAddress(href, ORIGIN, BASE, EDITOR)).toEqual({ kind: 'refused', reason: NO_FILE });
        }
    });
});

describe('opening', () => {
    it('write and an editor: editing; read only: reading in the same editor, said on the bar', () => {
        expect(openEditor(FACTS)).toMatchObject({ mode: 'edit', canEdit: true, editor: 'document', reason: null });
        expect(openEditor({ ...FACTS, rights: { read: true, write: false } }))
            .toMatchObject({ mode: 'view', canEdit: false, editor: 'document', reason: READ_ONLY });
    });

    it('a kind with a viewer only opens for reading even with write', () => {
        expect(openEditor({ ...FACTS, opensWith: { editor: null, viewer: 'viewer' } }))
            .toMatchObject({ mode: 'view', canEdit: false, editor: 'viewer', reason: VIEWER_ONLY });
    });

    it('no read, or neither declared: nothing opens, with the server\'s sentence or the general one', () => {
        const none = { ...FACTS, rights: { read: false, write: false } };
        expect(openEditor(none)).toMatchObject({ mode: 'refused', reason: CANNOT_OPEN, editor: null });
        expect(openEditor({ ...none, refusal: 'This file is in a closed section.' }).reason).toBe('This file is in a closed section.');
        expect(openEditor({ ...FACTS, opensWith: { editor: null, viewer: null } })).toMatchObject({ mode: 'refused', reason: NO_EDITOR });
    });
});

describe('saving', () => {
    it('Save is refused with a reason until something changed, while saving, and in reading mode', () => {
        const s = openEditor(FACTS);
        expect(save(s)).toEqual([s, { kind: 'refused', reason: NOTHING_CHANGED }]);
        const [running] = save(changed(s));
        expect(saveBlocked(running)).toBe(SAVING);
        const [viewing] = switchMode(s, 'view');
        expect(saveBlocked(viewing)).toBe(SWITCH_TO_EDIT);
        expect(saveBlocked(openEditor({ ...FACTS, rights: { read: true, write: false } }))).toBe(READ_ONLY);
    });

    it('Save sends the version opened; success is clean at the new version and stays open', () => {
        const [running, answer] = save(changed(openEditor(FACTS)));
        expect(answer).toEqual({ kind: 'save', version: 'v1' });
        const [after, next] = saved(running, 'v2');
        expect(after).toMatchObject({ version: 'v2', dirty: false, saving: false });
        expect(next).toEqual({ kind: 'none' });
    });

    it('Save and close closes once saved; with nothing to save it is the close itself', () => {
        const [running, answer] = saveAndClose(changed(openEditor(FACTS)));
        expect(answer.kind).toBe('save');
        expect(saved(running, 'v2')[1]).toEqual({ kind: 'close' });
        expect(saveAndClose(openEditor(FACTS))[1]).toEqual({ kind: 'close' });
    });

    it('412 is a conflict, never an overwrite; 404 is a deletion; the changes stay and no close follows', () => {
        const [running] = saveAndClose(changed(openEditor(FACTS)));
        const conflict = saveFailed(running, 412, null);
        expect(conflict).toMatchObject({ dirty: true, saving: false, closeAfterSave: false, problem: { kind: 'conflict', sentence: CONFLICT } });
        expect(saveFailed(running, 404, null).problem).toEqual({ kind: 'deleted', sentence: DELETED });
        expect(saveFailed(running, 500, 'Disk full.').problem).toEqual({ kind: 'failed', sentence: 'Disk full.' });
        expect(reloaded(conflict, 'v3')).toMatchObject({ version: 'v3', dirty: false, problem: null });
    });

    it('Save as is offered wherever the file is read, prefilled with its name', () => {
        expect(saveAs(openEditor({ ...FACTS, rights: { read: true, write: false } }))[1]).toEqual({ kind: 'save-as', name: 'Offer.docx' });
        expect(saveAs(openEditor({ ...FACTS, rights: { read: false, write: false } }))[1].kind).toBe('refused');
    });
});

describe('mode and closing', () => {
    it('editing is switched in place only where write is held; leaving it with changes asks first', () => {
        const ro = openEditor({ ...FACTS, rights: { read: true, write: false } });
        expect(switchMode(ro, 'edit')).toEqual([ro, { kind: 'refused', reason: READ_ONLY }]);
        const dirty = changed(openEditor(FACTS));
        expect(switchMode(dirty, 'view')[1]).toEqual({ kind: 'ask' });
        expect(resolveLeave(dirty, 'discard')[0]).toMatchObject({ mode: 'view', dirty: false });
        expect(resolveLeave(dirty, 'cancel')[0]).toBe(dirty);
        expect(resolveLeave(dirty, 'save')[1]).toEqual({ kind: 'save', version: 'v1' });
        const [viewing] = switchMode(openEditor(FACTS), 'view');
        expect(switchMode(viewing, 'edit')[0].mode).toBe('edit');
    });

    it('Close: clean closes, unsaved asks Save / Discard / Cancel, and a running save holds it', () => {
        const clean = openEditor(FACTS);
        expect(close(clean)[1]).toEqual({ kind: 'close' });
        const dirty = changed(clean);
        expect(close(dirty)[1]).toEqual({ kind: 'ask' });
        expect(resolveClose(dirty, 'discard')[1]).toEqual({ kind: 'close' });
        expect(resolveClose(dirty, 'cancel')[1]).toEqual({ kind: 'none' });
        const [running, answer] = resolveClose(dirty, 'save');
        expect(answer.kind).toBe('save');
        expect(close(running)[1]).toEqual({ kind: 'refused', reason: SAVING });
        expect(guardsLeaving(dirty)).toBe(true);
        expect(guardsLeaving(clean)).toBe(false);
    });

    it('reading mode never becomes unsaved', () => {
        const ro = openEditor({ ...FACTS, rights: { read: true, write: false } });
        expect(changed(ro).dirty).toBe(false);
    });
});

describe('a frame\'s message', () => {
    const frame = {};

    it('is acted on only from the own origin and that frame\'s window, in a known shape', () => {
        const ok = { origin: ORIGIN, source: frame, data: { type: 'coolms.editor.closed', path: '/a.txt', saved: true } };
        expect(acceptsFrameMessage(ok, ORIGIN, frame)).toEqual({ type: 'coolms.editor.closed', path: '/a.txt', saved: true });
        expect(acceptsFrameMessage({ ...ok, data: { type: 'coolms.editor.saved', path: '/a.txt' } }, ORIGIN, frame))
            .toEqual({ type: 'coolms.editor.saved', path: '/a.txt' });
        expect(acceptsFrameMessage({ ...ok, origin: 'https://evil.test' }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ok, source: {} }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ok, data: { type: 'coolms.editor.closed', path: '/a.txt' } }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ok, data: 'closed' }, ORIGIN, frame)).toBeNull();
    });
});
