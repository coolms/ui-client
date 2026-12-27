/**
 * The editor shell, without a framework: what every editor page shares around its editor. It reads the page's
 * address, decides how a file opens from the rights the server answered, holds the mode, the unsaved state and the
 * version the file was opened at, answers what Save, Save and close, Save as and Close ask of the host, and says where
 * Close goes. It never fetches: the host passes what the server said and does what the core answers.
 */

// The platform's URL parser (every runtime this runs in has it; the package names no platform's types).
declare class URL {
    constructor(url: string, base?: string);
    readonly origin: string;
    readonly username: string;
    readonly password: string;
    readonly pathname: string;
    readonly search: string;
    readonly hash: string;
    readonly searchParams: URLSearchParams;
}
declare class URLSearchParams {
    constructor(init?: Record<string, string>);
    get(name: string): string | null;
    set(name: string, value: string): void;
    toString(): string;
}

/** The files other people shared with the person: there a file is named by its id, not by a path of the person's own. */
export const SHARED_WITH_ME = 'shared-with-me';

/** `/<id>`, the way the server names a shared file. */
const SHARED_FILE = /^\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** What the page's address names. */
export interface EditorAddress {
    /** The file, by its path; a file of {@link space} by its id, `/<id>`. */
    readonly path: string;
    /** Where the path is read, when it is not among the person's own files. Absent, it is. */
    readonly space?: typeof SHARED_WITH_ME;
    /** Drawn without the page frame, inside a host's frame (an overlay or a content area). */
    readonly dialog: boolean;
    /** Where Close goes: a same-origin path checked by {@link safeReturn}; null for the host's default. */
    readonly returnTo: string | null;
    /** How the file opens, in the fragment: `#edit` or `#view`. Null where the address says neither; the page decides. */
    readonly mode?: EditorMode | null;
}

/** The page's address read: the file it names, or why it names none. */
export type AddressReading =
    | { readonly kind: 'address'; readonly address: EditorAddress }
    | { readonly kind: 'refused'; readonly reason: string };

/**
 * Where Close may go: `value` resolved against the page's origin, accepted only when it stays on that origin, under
 * `base`, and not on the editors page itself (`editorPath`, so Close cannot loop). Refused before resolving: a
 * backslash or a control character anywhere in the raw value. Answers the resolved path with its query and hash, or
 * null when refused.
 */
export function safeReturn(value: string | null, origin: string, base: string, editorPath: string): string | null {
    if (value === null || value === '') return null;
    // eslint-disable-next-line no-control-regex
    if (/[\\\u0000-\u001f\u007f]/.test(value)) return null;
    let url: URL;
    try {
        url = new URL(value, origin);
    } catch {
        return null;
    }
    if (url.origin !== new URL(origin).origin) return null;
    if (url.username !== '' || url.password !== '') return null;
    const path = url.pathname;
    if (!path.startsWith(withSlash(base))) return null;
    if (path === withSlash(editorPath) || path.startsWith(withSlash(editorPath)) || path === trimSlash(editorPath)) {
        return null;
    }
    return path + url.search + url.hash;
}

/**
 * The page's address read: `path` required, `view=dialog` for the framed drawing, `return` kept only when
 * {@link safeReturn} accepts it, and the mode its fragment names. `space` is taken only as {@link SHARED_WITH_ME} with
 * the id of a file: any other names no file here, and is never read as a path among the person's own files.
 */
export function parseEditorAddress(href: string, origin: string, base: string, editorPath: string): AddressReading {
    let url: URL;
    try {
        url = new URL(href, origin);
    } catch {
        return { kind: 'refused', reason: NO_FILE };
    }
    const path = url.searchParams.get('path');
    if (path === null || path.trim() === '' || !path.startsWith('/')) return { kind: 'refused', reason: NO_FILE };
    const space = url.searchParams.get('space');
    if (space !== null && (space !== SHARED_WITH_ME || !SHARED_FILE.test(path))) return { kind: 'refused', reason: NO_FILE };
    return {
        kind: 'address',
        address: {
            path,
            ...(space === null ? {} : { space: SHARED_WITH_ME }),
            dialog: url.searchParams.get('view') === 'dialog',
            returnTo: safeReturn(url.searchParams.get('return'), origin, base, editorPath),
            mode: modeOf(url.hash),
        },
    };
}

/** The editors page's address for a file: what Drive and Documents link to. */
export function editorAddress(address: EditorAddress, editorPath: string): string {
    const query = new URLSearchParams({ path: address.path });
    if (address.space !== undefined) query.set('space', address.space);
    if (address.returnTo !== null) query.set('return', address.returnTo);
    if (address.dialog) query.set('view', 'dialog');
    return `${withSlash(editorPath)}?${query.toString()}${address.mode == null ? '' : `#${address.mode}`}`;
}

/** The mode a fragment names alone, `#edit` or `#view`; null for any other. */
function modeOf(hash: string): EditorMode | null {
    return hash === '#edit' ? 'edit' : hash === '#view' ? 'view' : null;
}

/** A file open in a fragment: its mode, and its path where the page's own address is not the file's. */
export interface FileFragment {
    readonly mode: EditorMode;
    /** The file's whole path; null when the fragment is the mode alone and the page's address is the file's. */
    readonly path: string | null;
}

/**
 * The file a fragment opens. `#edit` and `#view` alone: the page's address is the file's. With a value, a window over
 * the page, whose address stays its own: `#edit=./new.docx` is a file under the page's folder, `#view=/a/b.pdf` one by
 * its whole path. `folder` is the page's folder, by its whole path.
 *
 * Each name of the path is URL-encoded by itself. Null for anything else: another word, a path that is neither `./` nor
 * `/`, an empty name, a `.` or `..`, and a name that hides a separator or a control character in its encoding. The
 * server still decides whether the path may be read.
 */
export function parseFileFragment(hash: string, folder: string): FileFragment | null {
    const alone = modeOf(hash);
    if (alone !== null) return { mode: alone, path: null };
    const found = /^#(edit|view)=(\.\/|\/)(.+)$/.exec(hash);
    if (found === null) return null;
    const names: string[] = [];
    for (const part of found[3]!.split('/')) {
        let name: string;
        try {
            name = decodeURIComponent(part);
        } catch {
            return null;
        }
        // eslint-disable-next-line no-control-regex
        if (name === '' || name === '.' || name === '..' || /[\\/\u0000-\u001f\u007f]/.test(name)) return null;
        names.push(name);
    }
    return { mode: found[1] as EditorMode, path: `${found[2] === '/' ? '/' : withSlash(folder)}${names.join('/')}` };
}

/**
 * The fragment that opens a file, as {@link parseFileFragment} reads it: the mode alone for a null path; else the path,
 * from the page's folder where the file is under it.
 */
export function fileFragment(file: FileFragment, folder: string): string {
    if (file.path === null) return `#${file.mode}`;
    const under = withSlash(folder);
    const inside = file.path.startsWith(under);
    const rest = inside ? file.path.slice(under.length) : file.path.replace(/^\//, '');
    return `#${file.mode}=${inside ? './' : '/'}${rest.split('/').map(encodeURIComponent).join('/')}`;
}

/** What the server answered of the file, passed to {@link openEditor}. */
export interface EditorFacts {
    readonly path: string;
    readonly name: string;
    readonly rights: { readonly read: boolean; readonly write: boolean };
    /** The kind's opening, as the file kinds registry declares it: an editor, a viewer, or neither. */
    readonly opensWith: { readonly editor: string | null; readonly viewer: string | null };
    /** The version the file is opened at; sent back with every save. */
    readonly version: string;
    /** The server's sentence when it refused the read; shown instead of the general one. */
    readonly refusal?: string | null;
}

export type EditorMode = 'edit' | 'view';

/** The shell's state. */
export interface EditorShellState {
    readonly path: string;
    readonly name: string;
    /** `refused`: nothing opens; {@link EditorShellState.reason} says why. */
    readonly mode: EditorMode | 'refused';
    /** Whether the file may be edited here at all (write held and an editor declared). */
    readonly canEdit: boolean;
    /** The editor that draws it: the declared editor, or the viewer when only reading is possible. */
    readonly editor: string | null;
    /** The bar's sentence: why it is read-only or refused; null when editing. */
    readonly reason: string | null;
    readonly version: string;
    readonly dirty: boolean;
    readonly saving: boolean;
    /** What went wrong with the last save, for the bar; null when nothing did. */
    readonly problem: SaveProblem | null;
    /** A save that closes once it succeeds (Save and close, or Save from the close question). */
    readonly closeAfterSave: boolean;
    /** A save asked for on leaving editing. Every save that succeeds ends in reading mode now; kept for the hosts that read it. */
    readonly viewAfterSave: boolean;
    /** Whether a save has succeeded since the file opened: the closed message's `saved`. */
    readonly savedHere: boolean;
    /** Whether the content changed while the save on its way ran: that change is not in what was sent. */
    readonly changedWhileSaving?: boolean;
}

/** What went wrong with a save. */
export type SaveProblem =
    | { readonly kind: 'conflict'; readonly sentence: string }
    | { readonly kind: 'deleted'; readonly sentence: string }
    | { readonly kind: 'failed'; readonly sentence: string };

export const NO_FILE = 'This address names no file.';
export const READ_ONLY = "View only: you can't edit this file.";
export const VIEWER_ONLY = 'This kind of file opens for reading.';
export const NO_EDITOR = 'No editor opens this kind of file.';
export const CANNOT_OPEN = 'You cannot open this file.';
export const NOTHING_CHANGED = 'No changes to save.';
export const SWITCH_TO_EDIT = 'Switch to editing to save.';
export const SAVING = 'Saving...';
export const CONFLICT = 'Someone saved this file after you opened it.';
export const DELETED = 'This file was deleted after you opened it.';
export const NOT_SAVED = 'The file was not saved. Try again.';

/**
 * How the file opens: write held and an editor declared, editing; read held, reading with the declared editor (or
 * the viewer when no editor is declared); no read, or neither declared, nothing opens.
 */
export function openEditor(facts: EditorFacts): EditorShellState {
    const base = {
        path: facts.path,
        name: facts.name,
        version: facts.version,
        dirty: false,
        saving: false,
        problem: null,
        closeAfterSave: false,
        viewAfterSave: false,
        savedHere: false,
    };
    const { editor, viewer } = facts.opensWith;
    if (!facts.rights.read) {
        const said = facts.refusal?.trim();
        return { ...base, mode: 'refused', canEdit: false, editor: null, reason: said ? said : CANNOT_OPEN };
    }
    if (editor === null && viewer === null) {
        return { ...base, mode: 'refused', canEdit: false, editor: null, reason: NO_EDITOR };
    }
    if (editor === null) return { ...base, mode: 'view', canEdit: false, editor: viewer, reason: VIEWER_ONLY };
    if (!facts.rights.write) return { ...base, mode: 'view', canEdit: false, editor, reason: READ_ONLY };
    return { ...base, mode: 'edit', canEdit: true, editor, reason: null };
}

/** What a command asks of the host. */
export type ShellAnswer =
    | { readonly kind: 'none' }
    /** Save the editor's content, sending `version` as If-Match. */
    | { readonly kind: 'save'; readonly version: string }
    /** Open the create-file step prefilled with `name` (the extension shown read-only beside it). */
    | { readonly kind: 'save-as'; readonly name: string }
    /** Ask Save / Discard / Cancel: there are unsaved changes. */
    | { readonly kind: 'ask' }
    /** Close: go to the return target (or tell the frame's parent). `saved`: whether anything was saved here. */
    | { readonly kind: 'close'; readonly saved: boolean }
    /** Redraw the editor at the version opened (or last saved): the unsaved changes were discarded. */
    | { readonly kind: 'revert' }
    /** The command cannot run now; show the reason. */
    | { readonly kind: 'refused'; readonly reason: string };

const NONE: ShellAnswer = { kind: 'none' };

/** The editor's content changed. While a save runs the change is remembered: {@link saved} does not count it as saved. */
export function changed(state: EditorShellState): EditorShellState {
    if (state.mode !== 'edit') return state;
    return state.saving ? { ...state, dirty: true, changedWhileSaving: true } : { ...state, dirty: true };
}

/** Why Save cannot run now, or null when it can: the split button's reason line. */
export function saveBlocked(state: EditorShellState): string | null {
    if (state.mode !== 'edit') return state.canEdit ? SWITCH_TO_EDIT : (state.reason ?? READ_ONLY);
    if (state.saving) return SAVING;
    if (!state.dirty) return NOTHING_CHANGED;
    return null;
}

/** Save pressed (the split button's primary, or Ctrl+S / Cmd+S). */
export function save(state: EditorShellState): [EditorShellState, ShellAnswer] {
    const blocked = saveBlocked(state);
    if (blocked !== null) return [state, { kind: 'refused', reason: blocked }];
    return [{ ...state, saving: true, problem: null, changedWhileSaving: false }, { kind: 'save', version: state.version }];
}

/** Save and close: a save that closes once it succeeds; with nothing to save, the close itself. */
export function saveAndClose(state: EditorShellState): [EditorShellState, ShellAnswer] {
    if (state.mode === 'edit' && !state.dirty && !state.saving) return [state, { kind: 'close', saved: state.savedHere }];
    const [next, answer] = save(state);
    return answer.kind === 'save' ? [{ ...next, closeAfterSave: true }, answer] : [next, answer];
}

/** Save as: the create-file step, prefilled with this file's name. Allowed wherever the file is read. */
export function saveAs(state: EditorShellState): [EditorShellState, ShellAnswer] {
    if (state.mode === 'refused') return [state, { kind: 'refused', reason: state.reason ?? CANNOT_OPEN }];
    if (state.saving) return [state, { kind: 'refused', reason: SAVING }];
    return [state, { kind: 'save-as', name: state.name }];
}

/**
 * The host's save succeeded: clean, at the server's new version, and in reading mode with what was just saved (the
 * editor shows its own content read only, nothing is fetched again); closes when the save was meant to. A change made
 * while the save ran is not in it: editing goes on at the new version, unsaved, and nothing closes.
 */
export function saved(state: EditorShellState, version: string): [EditorShellState, ShellAnswer] {
    if (state.mode === 'edit' && state.dirty && state.changedWhileSaving === true) {
        return [{
            ...state,
            version,
            saving: false,
            problem: null,
            closeAfterSave: false,
            viewAfterSave: false,
            savedHere: true,
            changedWhileSaving: false,
        }, NONE];
    }
    const next: EditorShellState = {
        ...state,
        version,
        dirty: false,
        saving: false,
        problem: null,
        closeAfterSave: false,
        viewAfterSave: false,
        savedHere: true,
        changedWhileSaving: false,
        mode: 'view',
    };
    return [next, state.closeAfterSave ? { kind: 'close', saved: true } : NONE];
}

/**
 * The host's save failed. 412: saved by someone else meanwhile, never overwritten (Reload or Save as). 404: deleted
 * meanwhile (Save as is the one way on). Anything else: the server's sentence. The changes stay, unsaved.
 */
export function saveFailed(state: EditorShellState, status: number, sentence: string | null): EditorShellState {
    const problem: SaveProblem = status === 412 || status === 409
        ? { kind: 'conflict', sentence: CONFLICT }
        : status === 404
            ? { kind: 'deleted', sentence: DELETED }
            : { kind: 'failed', sentence: sentence?.trim() ? sentence.trim() : NOT_SAVED };
    return { ...state, saving: false, closeAfterSave: false, viewAfterSave: false, changedWhileSaving: false, problem };
}

/** The file reloaded at the server's version (after a conflict, the person having agreed to drop their changes). */
export function reloaded(state: EditorShellState, version: string): EditorShellState {
    return { ...state, version, dirty: false, saving: false, problem: null, closeAfterSave: false, viewAfterSave: false };
}

/**
 * The mode switched in place: editing only where it is possible; leaving editing with unsaved changes asks first
 * ({@link resolveLeave} with the person's choice).
 */
export function switchMode(state: EditorShellState, mode: EditorMode): [EditorShellState, ShellAnswer] {
    if (state.mode === 'refused' || state.mode === mode) return [state, NONE];
    if (mode === 'edit') {
        return state.canEdit ? [{ ...state, mode: 'edit', reason: null }, NONE] : [state, { kind: 'refused', reason: state.reason ?? READ_ONLY }];
    }
    if (state.dirty) return [state, { kind: 'ask' }];
    return [{ ...state, mode: 'view', reason: null }, NONE];
}

/** Close pressed (the bar's cross, Esc, or the host's own close): clean, it closes; with unsaved changes, it asks. */
export function close(state: EditorShellState): [EditorShellState, ShellAnswer] {
    if (state.saving) return [state, { kind: 'refused', reason: SAVING }];
    return state.dirty ? [state, { kind: 'ask' }] : [state, { kind: 'close', saved: state.savedHere }];
}

/** The answer to the close question: Save (then close), Discard (close, the changes dropped), or Cancel (stay). */
export function resolveClose(state: EditorShellState, choice: 'save' | 'discard' | 'cancel'): [EditorShellState, ShellAnswer] {
    if (choice === 'cancel') return [state, NONE];
    if (choice === 'discard') return [{ ...state, dirty: false }, { kind: 'close', saved: state.savedHere }];
    return saveAndClose(state);
}

/**
 * The answer to the question asked when leaving editing: Save (reading mode once saved), Discard (reading mode, the
 * editor redrawn at the version it holds), or Cancel (stay editing).
 */
export function resolveLeave(state: EditorShellState, choice: 'save' | 'discard' | 'cancel'): [EditorShellState, ShellAnswer] {
    if (choice === 'cancel') return [state, NONE];
    if (choice === 'discard') return [{ ...state, dirty: false, mode: 'view' }, { kind: 'revert' }];
    const [next, answer] = save(state);
    return answer.kind === 'save' ? [{ ...next, viewAfterSave: true }, answer] : [next, answer];
}

/** Whether the browser's own leave guard is set: while there are unsaved changes or a save is running. */
export function guardsLeaving(state: EditorShellState): boolean {
    return state.dirty || state.saving;
}

/**
 * What the framed page tells its host (sent only when framed, to the page's own origin). Until `ready`, the host keeps a
 * close of its own.
 */
export type EditorFrameMessage =
    /** The page's bar, with its close, is drawn: from now on the page alone closes the frame. Sent once. */
    | { readonly type: 'coolms.editor.ready'; readonly path: string }
    /** How the file is open: right after `ready`, as the rights of the file decided it, then on each change. */
    | { readonly type: 'coolms.editor.mode'; readonly mode: EditorMode }
    | { readonly type: 'coolms.editor.saved'; readonly path: string }
    | { readonly type: 'coolms.editor.closed'; readonly path: string; readonly saved: boolean }
    /** The answer to `leave` when the person chose to stay: the frame is still open. */
    | { readonly type: 'coolms.editor.stays' }
    /**
     * The server holds the file and cannot read what is in it, so no editor can show it: sent once, at the opening, when
     * nothing can have been written yet. A host with a viewer of its own shows the file there. `reason` is the server's
     * sentence for the person, null when it gave none; a host draws it as text, never as HTML.
     */
    | { readonly type: 'coolms.editor.unreadable'; readonly path: string; readonly reason: string | null }
    /**
     * The page closed to go elsewhere in its host (a link of the trail in its bar), its question about unsaved changes
     * already answered: the host closes the frame and moves to `href`, an address on its own site (see {@link siteAddress}).
     */
    | { readonly type: 'coolms.editor.go'; readonly href: string };

/**
 * Whether an address stays on the site it is followed on: a path from the site's root, not another site's address
 * ("//host", "https:", "javascript:"), and, as {@link safeReturn}, no backslash or control character. A host still
 * follows it through safeReturn, which knows its origin and base.
 */
export function siteAddress(href: string): boolean {
    // eslint-disable-next-line no-control-regex
    return href.startsWith('/') && !href.startsWith('//') && !/[\\\u0000-\u001f\u007f]/.test(href);
}

/**
 * What the host tells the framed page. `leave`: close as the page's own close does, with its question when something is
 * unsaved; the answer is `closed` or `stays`. A second one while the question is open is ignored.
 */
export type EditorHostMessage = { readonly type: 'coolms.editor.leave' };

/** A message of either side, read from anything: one of the known shapes, its known fields alone, or null. */
export function readEditorMessage(data: unknown): EditorFrameMessage | EditorHostMessage | null {
    if (data === null || typeof data !== 'object') return null;
    const d = data as { type?: unknown; path?: unknown; saved?: unknown; mode?: unknown; href?: unknown; reason?: unknown };
    switch (d.type) {
        case 'coolms.editor.leave':
        case 'coolms.editor.stays':
            return { type: d.type };
        case 'coolms.editor.mode':
            return d.mode === 'edit' || d.mode === 'view' ? { type: d.type, mode: d.mode } : null;
        case 'coolms.editor.ready':
        case 'coolms.editor.saved':
            return typeof d.path === 'string' ? { type: d.type, path: d.path } : null;
        case 'coolms.editor.closed':
            return typeof d.path === 'string' && typeof d.saved === 'boolean' ? { type: d.type, path: d.path, saved: d.saved } : null;
        case 'coolms.editor.unreadable':
            return typeof d.path === 'string' && (d.reason === null || typeof d.reason === 'string') ? { type: d.type, path: d.path, reason: d.reason } : null;
        case 'coolms.editor.go':
            return typeof d.href === 'string' && siteAddress(d.href) ? { type: d.type, href: d.href } : null;
        default:
            return null;
    }
}

/** A window's message event, as far as these functions read it. */
interface ReceivedMessage {
    readonly origin: string;
    readonly source: unknown;
    readonly data: unknown;
}

const sentBy = (event: ReceivedMessage, ownOrigin: string, sender: unknown): boolean =>
    event.origin === ownOrigin && event.source === sender && sender !== null && sender !== undefined;

/** Whether a message received from a frame is one the host acts on: from its own origin and that frame's window. */
export function acceptsFrameMessage(event: ReceivedMessage, ownOrigin: string, frameWindow: unknown): EditorFrameMessage | null {
    if (!sentBy(event, ownOrigin, frameWindow)) return null;
    const message = readEditorMessage(event.data);
    return message === null || message.type === 'coolms.editor.leave' ? null : message;
}

/**
 * Whether a message the page received is one it acts on: from its own origin and the window that frames it. `parentWindow`
 * is null for a page that is not framed, whose `window.parent` is itself: it acts on none.
 */
export function acceptsHostMessage(event: ReceivedMessage, ownOrigin: string, parentWindow: unknown): EditorHostMessage | null {
    if (!sentBy(event, ownOrigin, parentWindow)) return null;
    const message = readEditorMessage(event.data);
    return message?.type === 'coolms.editor.leave' ? message : null;
}

function withSlash(p: string): string {
    return p.endsWith('/') ? p : p + '/';
}

function trimSlash(p: string): string {
    return p.endsWith('/') ? p.slice(0, -1) : p;
}
