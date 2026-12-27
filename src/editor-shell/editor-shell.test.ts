import { describe, expect, it } from 'vitest';
import {
    acceptsFrameMessage,
    acceptsHostMessage,
    CANNOT_OPEN,
    changed,
    close,
    CONFLICT,
    DELETED,
    editorAddress,
    fileFragment,
    guardsLeaving,
    NO_EDITOR,
    NO_FILE,
    NOT_SAVED,
    NOTHING_CHANGED,
    openEditor,
    parseEditorAddress,
    parseFileFragment,
    readEditorMessage,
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
    SHARED_WITH_ME,
    SAVING,
    siteAddress,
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
            address: { path: '/home/u/Offer.docx', dialog: true, returnTo: '/workspace/drive/', mode: null },
        });
    });

    it('drops an unsafe return, keeping the file', () => {
        const read = parseEditorAddress('/workspace/edit/?path=/a.txt&return=//evil.test/', ORIGIN, BASE, EDITOR);
        expect(read).toEqual({ kind: 'address', address: { path: '/a.txt', dialog: false, returnTo: null, mode: null } });
    });

    it('names a file somebody shared by its id, and reads it back', () => {
        const path = '/0192f0c1-7a5e-7c3d-9b1e-3f2a4d5c6b7a';
        const href = editorAddress({ path, space: SHARED_WITH_ME, dialog: true, returnTo: '/workspace/drive/shared-with-me', mode: 'edit' }, EDITOR);
        expect(href).toContain('space=shared-with-me');
        expect(parseEditorAddress(href, ORIGIN, BASE, EDITOR)).toEqual({
            kind: 'address',
            address: { path, space: SHARED_WITH_ME, dialog: true, returnTo: '/workspace/drive/shared-with-me', mode: 'edit' },
        });
        expect(editorAddress({ path, dialog: true, returnTo: null }, EDITOR), 'the control').not.toContain('space=');
    });

    it('refuses another space and a path in it, and never looks among the own files instead', () => {
        const id = '/0192f0c1-7a5e-7c3d-9b1e-3f2a4d5c6b7a';
        for (const query of [
            `space=&path=${id}`, `space=trash&path=${id}`, `space=Shared-With-Me&path=${id}`, 'space=shared-with-me&path=/home/u/Offer.docx',
            `space=shared-with-me&path=${id}/more`, 'space=shared-with-me&path=/', 'space=shared-with-me',
        ]) expect(parseEditorAddress(`${EDITOR}?${query}`, ORIGIN, BASE, EDITOR), query).toEqual({ kind: 'refused', reason: NO_FILE });
        expect(parseEditorAddress(`${EDITOR}?path=${id}`, ORIGIN, BASE, EDITOR), 'the control').toMatchObject({ kind: 'address', address: { path: id } });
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

    it('Save sends the version opened; success is clean at the new version, stays open and switches to reading', () => {
        const [running, answer] = save(changed(openEditor(FACTS)));
        expect(answer).toEqual({ kind: 'save', version: 'v1' });
        expect(running.mode).toBe('edit');
        const [after, next] = saved(running, 'v2');
        expect(after).toMatchObject({ version: 'v2', dirty: false, saving: false, mode: 'view' });
        expect(next).toEqual({ kind: 'none' });
    });

    it('Save and close closes once saved; with nothing to save it is the close itself', () => {
        const [running, answer] = saveAndClose(changed(openEditor(FACTS)));
        expect(answer.kind).toBe('save');
        expect(saved(running, 'v2')[1]).toEqual({ kind: 'close', saved: true });
        expect(saveAndClose(openEditor(FACTS))[1]).toEqual({ kind: 'close', saved: false });
    });

    it('412 is a conflict, never an overwrite; 404 is a deletion; the changes stay and no close follows', () => {
        const [running] = saveAndClose(changed(openEditor(FACTS)));
        const conflict = saveFailed(running, 412, null);
        expect(conflict).toMatchObject({ dirty: true, saving: false, closeAfterSave: false, problem: { kind: 'conflict', sentence: CONFLICT } });
        expect(saveFailed(running, 404, null).problem).toEqual({ kind: 'deleted', sentence: DELETED });
        expect(saveFailed(running, 500, 'Disk full.').problem).toEqual({ kind: 'failed', sentence: 'Disk full.' });
        expect(saveFailed(running, 500, null).problem).toEqual({ kind: 'failed', sentence: NOT_SAVED });
        expect(reloaded(conflict, 'v3')).toMatchObject({ version: 'v3', dirty: false, problem: null });
    });

    it('Save as is offered wherever the file is read, prefilled with its name', () => {
        expect(saveAs(openEditor({ ...FACTS, rights: { read: true, write: false } }))[1]).toEqual({ kind: 'save-as', name: 'Offer.docx' });
        expect(saveAs(openEditor({ ...FACTS, rights: { read: false, write: false } }))[1].kind).toBe('refused');
    });
});

describe('a change made while a save runs', () => {
    const saving = () => save(changed(openEditor(FACTS)))[0];

    it('is not in the version saved: editing goes on, unsaved, and Save sends the new version', () => {
        const [after, answer] = saved(changed(saving()), 'v2');
        expect(answer).toEqual({ kind: 'none' });
        expect(after).toMatchObject({ mode: 'edit', dirty: true, saving: false, version: 'v2', savedHere: true });
        expect(saveBlocked(after)).toBeNull();
        expect(save(after)[1]).toEqual({ kind: 'save', version: 'v2' });
        expect(close(after)[1]).toEqual({ kind: 'ask' });
    });

    it('Save and close does not close over it, nor does the next plain Save', () => {
        const [asked] = saveAndClose(changed(openEditor(FACTS)));
        const [after, answer] = saved(changed(asked), 'v2');
        expect(answer).toEqual({ kind: 'none' });
        expect(after.mode).toBe('edit');
        expect(saved(save(after)[0], 'v3')).toMatchObject([{ mode: 'view', dirty: false, version: 'v3' }, { kind: 'none' }]);
    });

    it('is told apart from the change the save was for: with none meanwhile it is saved as ever', () => {
        expect(saved(saving(), 'v2')[0]).toMatchObject({ mode: 'view', dirty: false, version: 'v2' });
    });

    it('is forgotten once the save is refused, so the next one counts its own', () => {
        const refused = saveFailed(changed(saving()), 500, null);
        expect(refused.dirty).toBe(true);
        expect(saved(save(refused)[0], 'v2')[0]).toMatchObject({ mode: 'view', dirty: false });
    });

    it('discarded on leaving editing while the save runs: nothing is left unsaved', () => {
        const [left] = resolveLeave(changed(saving()), 'discard');
        expect(saved(left, 'v2')[0]).toMatchObject({ mode: 'view', dirty: false, saving: false, version: 'v2' });
    });

    it('discarded while Save and close runs: it closes, there is nothing left to stay for', () => {
        const [asked] = saveAndClose(changed(openEditor(FACTS)));
        const [left] = resolveLeave(changed(asked), 'discard');
        expect(saved(left, 'v2')[1]).toEqual({ kind: 'close', saved: true });
    });
});

describe('mode and closing', () => {
    it('editing is switched in place only where write is held; leaving it with changes asks first', () => {
        const ro = openEditor({ ...FACTS, rights: { read: true, write: false } });
        expect(switchMode(ro, 'edit')).toEqual([ro, { kind: 'refused', reason: READ_ONLY }]);
        const dirty = changed(openEditor(FACTS));
        expect(switchMode(dirty, 'view')[1]).toEqual({ kind: 'ask' });
        expect(resolveLeave(dirty, 'cancel')[0]).toBe(dirty);
        const [viewing] = switchMode(openEditor(FACTS), 'view');
        expect(switchMode(viewing, 'edit')[0].mode).toBe('edit');
    });

    it('Close: clean closes, unsaved asks Save / Discard / Cancel, and a running save holds it', () => {
        const clean = openEditor(FACTS);
        expect(close(clean)[1]).toEqual({ kind: 'close', saved: false });
        const dirty = changed(clean);
        expect(close(dirty)[1]).toEqual({ kind: 'ask' });
        expect(resolveClose(dirty, 'discard')[1]).toEqual({ kind: 'close', saved: false });
        expect(resolveClose(dirty, 'cancel')[1]).toEqual({ kind: 'none' });
        const [running, answer] = resolveClose(dirty, 'save');
        expect(answer.kind).toBe('save');
        expect(close(running)[1]).toEqual({ kind: 'refused', reason: SAVING });
        expect(guardsLeaving(dirty)).toBe(true);
        expect(guardsLeaving(clean)).toBe(false);
    });

    it('Save chosen on leaving editing ends in reading mode once saved; a failed save stays editing', () => {
        const dirty = changed(openEditor(FACTS));
        const [running, answer] = resolveLeave(dirty, 'save');
        expect(answer).toEqual({ kind: 'save', version: 'v1' });
        expect(saved(running, 'v2')[0]).toMatchObject({ mode: 'view', dirty: false, version: 'v2' });
        const failed = saveFailed(running, 500, null);
        expect(failed).toMatchObject({ mode: 'edit', dirty: true, viewAfterSave: false });
        expect(saved(save(failed)[0], 'v2')[0].mode).toBe('view');
    });

    it('Discard chosen on leaving editing asks the host to redraw the version held, in reading mode', () => {
        const [after, answer] = resolveLeave(changed(openEditor(FACTS)), 'discard');
        expect(answer).toEqual({ kind: 'revert' });
        expect(after).toMatchObject({ mode: 'view', dirty: false });
    });

    it('the close says whether a save succeeded here since the file opened', () => {
        const [running] = save(changed(openEditor(FACTS)));
        const [afterSave] = saved(running, 'v2');
        expect(close(afterSave)[1]).toEqual({ kind: 'close', saved: true });
        expect(resolveClose(changed(afterSave), 'discard')[1]).toEqual({ kind: 'close', saved: true });
        expect(close(saveFailed(running, 412, null))[1]).toEqual({ kind: 'ask' });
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
        const ready = { ...ok, data: { type: 'coolms.editor.ready', path: '/a.txt' } };
        expect(acceptsFrameMessage(ready, ORIGIN, frame)).toEqual({ type: 'coolms.editor.ready', path: '/a.txt' });
        expect(acceptsFrameMessage({ ...ready, origin: 'https://evil.test' }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ready, source: {} }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ready, data: { type: 'coolms.editor.ready' } }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ok, source: {} }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ok, data: { type: 'coolms.editor.closed', path: '/a.txt' } }, ORIGIN, frame)).toBeNull();
        expect(acceptsFrameMessage({ ...ok, data: 'closed' }, ORIGIN, frame)).toBeNull();
    });

    it('says the mode it is open in, and that the person stays; a mode of no known word is none', () => {
        const from = (data: unknown) => acceptsFrameMessage({ origin: ORIGIN, source: frame, data }, ORIGIN, frame);
        expect(from({ type: 'coolms.editor.mode', mode: 'view', extra: 1 })).toEqual({ type: 'coolms.editor.mode', mode: 'view' });
        expect(from({ type: 'coolms.editor.mode', mode: 'refused' })).toBeNull();
        expect(from({ type: 'coolms.editor.stays' })).toEqual({ type: 'coolms.editor.stays' });
        // The host's own word is not one a frame says.
        expect(from({ type: 'coolms.editor.leave' })).toBeNull();
    });

    it('says that a file cannot be read, with the sentence of the server or without one', () => {
        const from = (data: unknown) => acceptsFrameMessage({ origin: ORIGIN, source: frame, data }, ORIGIN, frame);
        const type = 'coolms.editor.unreadable', path = '/old.docx';
        expect(from({ type, path, reason: 'This is not a Word file.', extra: 1 })).toEqual({ type, path, reason: 'This is not a Word file.' });
        expect(from({ type, path, reason: null })).toEqual({ type, path, reason: null });
        for (const wrong of [{ type, path }, { type, reason: null }, { type, path: 7, reason: null }, { type, path, reason: 7 }, { type, path, reason: { html: '<b>' } }]) {
            expect(from(wrong), JSON.stringify(wrong)).toBeNull();
        }
    });

    it('the page asks its host to go to a place on that same site, and nowhere else', () => {
        const from = (data: unknown) => acceptsFrameMessage({ origin: ORIGIN, source: frame, data }, ORIGIN, frame);
        expect(from({ type: 'coolms.editor.go', href: '/workspace/documents/own/Offers%202027' }))
            .toEqual({ type: 'coolms.editor.go', href: '/workspace/documents/own/Offers%202027' });
        for (const href of ['//evil.test/x', 'https://evil.test/', 'javascript:alert(1)', 'workspace', '/\\evil.test', '/a\nb', 7]) {
            expect(from({ type: 'coolms.editor.go', href }), String(href)).toBeNull();
        }
        expect(from({ type: 'coolms.editor.go' })).toBeNull();
    });

    it('a place on the site is a path from its root, with no backslash or control character', () => {
        expect(siteAddress('/workspace/')).toBe(true);
        expect(siteAddress('//host')).toBe(false);
        expect(siteAddress('/\\host')).toBe(false);
        expect(siteAddress('/a\u007fb')).toBe(false);
        expect(siteAddress('https://host/')).toBe(false);
    });

    it('the page leaves only at the word of the window that frames it, on its own origin', () => {
        const host = {};
        const leave = { origin: ORIGIN, source: host, data: { type: 'coolms.editor.leave' } };
        expect(acceptsHostMessage(leave, ORIGIN, host)).toEqual({ type: 'coolms.editor.leave' });
        expect(acceptsHostMessage({ ...leave, origin: 'https://evil.test' }, ORIGIN, host)).toBeNull();
        expect(acceptsHostMessage({ ...leave, source: {} }, ORIGIN, host)).toBeNull();
        expect(acceptsHostMessage({ ...leave, source: null }, ORIGIN, null)).toBeNull();
        expect(acceptsHostMessage({ ...leave, data: { type: 'coolms.editor.stays' } }, ORIGIN, host)).toBeNull();
    });

    it('anything else is no message', () => {
        for (const data of [null, undefined, 'coolms.editor.leave', 7, {}, { type: 'coolms.editor.other' }, { type: 'coolms.editor.saved' }]) expect(readEditorMessage(data)).toBeNull();
    });
});

describe('the mode in the address', () => {
    const read = (hash: string) => parseEditorAddress(`${EDITOR}?path=%2Fa.txt${hash}`, ORIGIN, BASE, EDITOR);

    it('is the fragment, written and read back; none, or another word, is null and the page decides', () => {
        for (const mode of ['edit', 'view'] as const) {
            const href = editorAddress({ path: '/a.txt', dialog: false, returnTo: null, mode }, EDITOR);
            expect(href.endsWith(`#${mode}`)).toBe(true);
            expect(parseEditorAddress(href, ORIGIN, BASE, EDITOR)).toMatchObject({ kind: 'address', address: { path: '/a.txt', mode } });
        }
        expect(read('')).toMatchObject({ address: { mode: null } });
        expect(read('#other')).toMatchObject({ address: { mode: null } });
        expect(editorAddress({ path: '/a.txt', dialog: false, returnTo: null }, EDITOR)).not.toContain('#');
        expect(editorAddress({ path: '/a.txt', dialog: false, returnTo: null, mode: null }, EDITOR)).not.toContain('#');
    });
});

describe('a file open in a fragment', () => {
    const FOLDER = '/home/u/docs';

    it('the mode alone, a file under the page\'s folder, and one by its whole path', () => {
        expect(parseFileFragment('#edit', FOLDER)).toEqual({ mode: 'edit', path: null });
        expect(parseFileFragment('#edit=./new.docx', FOLDER)).toEqual({ mode: 'edit', path: '/home/u/docs/new.docx' });
        expect(parseFileFragment('#view=./2026/Q3%20%231.pdf', `${FOLDER}/`)).toEqual({ mode: 'view', path: '/home/u/docs/2026/Q3 #1.pdf' });
        expect(parseFileFragment('#view=/shared/a.pdf', FOLDER)).toEqual({ mode: 'view', path: '/shared/a.pdf' });
        expect(parseFileFragment('#view=./a=b.txt', '/')).toEqual({ mode: 'view', path: '/a=b.txt' });
    });

    it('anything that is not a plain path is none', () => {
        for (const hash of ['', '#', '#other', '#edit=', '#edit=./', '#edit=/', '#edit=new.docx', '#edit=../a', '#edit=./../a', '#edit=./%2e%2e/a', '#edit=./a//b', '#edit=./a%2Fb', '#edit=./a%5Cb', '#edit=./a%00', '#edit=./%', '#save=./a']) {
            expect(parseFileFragment(hash, FOLDER), hash).toBeNull();
        }
    });

    it('is written as it is read, from the page\'s folder where the file is under it', () => {
        for (const path of ['/home/u/docs/Q3 #1 & 50%.docx', '/home/u/docs/a/b.pdf', '/home/u/docs2/c.pdf', '/d.pdf', null]) {
            for (const mode of ['edit', 'view'] as const) expect(parseFileFragment(fileFragment({ mode, path }, FOLDER), FOLDER)).toEqual({ mode, path });
        }
        expect(fileFragment({ mode: 'edit', path: '/home/u/docs/new.docx' }, FOLDER)).toBe('#edit=./new.docx');
        expect(fileFragment({ mode: 'view', path: '/home/u/docs2/c.pdf' }, FOLDER)).toBe('#view=/home/u/docs2/c.pdf');
    });
});
