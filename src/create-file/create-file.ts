/**
 * Creating a file in a folder, without a framework: the kinds the server offers there (its `creatable-kinds` answer),
 * the kind and format chosen, the name typed without its extension and the extension shown beside it (never typed;
 * it follows the format, and an option such as Template changes it: .docx becomes .dotx), whether Create is ready, and
 * the request the server takes. The kind's options are a server form, drawn by the host's form renderer; this core
 * holds their values and reads only the boolean options that change the extension.
 */

/** An extension a format takes while one of the kind's boolean options is on (Template: docx -> dotx). */
export interface ExtensionWhen {
    readonly option: string;
    readonly extension: string;
}

/** One format a kind is created in. */
export interface CreatableFormat {
    readonly format: string;
    readonly label: string;
    /** Without its dot: "docx". */
    readonly extension: string;
    readonly extensionWhen?: ReadonlyArray<ExtensionWhen>;
}

/** A kind of file the server lets this person create in the folder. */
export interface CreatableKind {
    readonly kind: string;
    readonly label: string;
    /** A semantic icon id, as the kind table names them ("file-word", "file-image"). */
    readonly icon: string;
    readonly formats: ReadonlyArray<CreatableFormat>;
    readonly defaultFormat: string;
    /**
     * The kind's options as the server form renderer draws any server form (its render definition, built for this
     * caller: the Template toggle is left out for one without the authoring right); null when it has none.
     */
    readonly options: unknown;
    /** The options' first values (an image's width and height), since a render definition carries no defaults. */
    readonly optionValues?: Readonly<Record<string, unknown>>;
    /** What opens what this kind creates; a host shows Edit only if it has that editor. */
    readonly opensWith: { readonly editor: string | null; readonly viewer: string | null };
}

/** What the dialog holds. */
export interface CreateFileState {
    readonly folder: string;
    readonly kinds: ReadonlyArray<CreatableKind>;
    readonly kind: string | null;
    readonly format: string | null;
    /** The name as typed, without its extension. */
    readonly name: string;
    /** The options form's values, as the host's form renderer gives them. */
    readonly options: Readonly<Record<string, unknown>>;
}

/** The body of the request that creates the file. */
export interface CreateFileRequest {
    readonly folder: string;
    readonly kind: string;
    readonly format: string;
    readonly name: string;
    readonly options: Readonly<Record<string, unknown>>;
}

/** The dialog for a folder, on the server's answer: the first kind chosen, in its default format. */
export function createFileDialog(folder: string, kinds: ReadonlyArray<CreatableKind>): CreateFileState {
    const first = kinds[0] ?? null;
    return {
        folder,
        kinds,
        kind: first?.kind ?? null,
        format: first === null ? null : formatOf(first, first.defaultFormat)?.format ?? first.formats[0]?.format ?? null,
        name: '',
        options: { ...(first?.optionValues ?? {}) },
    };
}

/** Whether the folder offers anything to create: an empty answer is a folder this person may not create in. */
export function offersCreate(state: CreateFileState): boolean {
    return state.kinds.length > 0;
}

/** The kind chosen, in its default format; its options start over from its own first values (another form). */
export function chooseKind(state: CreateFileState, kind: string): CreateFileState {
    const found = state.kinds.find(k => k.kind === kind);
    if (found === undefined) return state;
    return {
        ...state,
        kind: found.kind,
        format: formatOf(found, found.defaultFormat)?.format ?? found.formats[0]?.format ?? null,
        options: { ...(found.optionValues ?? {}) },
    };
}

/** The format chosen, one the kind offers; any other is ignored. */
export function chooseFormat(state: CreateFileState, format: string): CreateFileState {
    const kind = kindOf(state);
    return kind !== null && formatOf(kind, format) !== null ? { ...state, format } : state;
}

/**
 * The name as typed. An extension cannot be typed: a trailing dot and letters that are an extension this kind
 * creates are taken off, so "report.docx" is the name "report".
 */
export function typeName(state: CreateFileState, typed: string): CreateFileState {
    return { ...state, name: withoutKnownExtension(typed, kindOf(state)) };
}

/** The options form's values, as the form renderer reports them. */
export function setOptions(state: CreateFileState, options: Readonly<Record<string, unknown>>): CreateFileState {
    return { ...state, options };
}

/**
 * The extension shown beside the name, without its dot: the first `extensionWhen` whose option is on (exactly true),
 * else the format's own; null before a format is chosen.
 */
export function shownExtension(state: CreateFileState): string | null {
    const format = formatOfState(state);
    if (format === null) return null;
    const when = (format.extensionWhen ?? []).find(w => state.options[w.option] === true);
    return when?.extension ?? format.extension;
}

/** The most characters a name holds, without its extension. */
export const NAME_MAX = 200;

/**
 * Which rule a name breaks, as the server refuses names; each host words it from its own catalogue. A forbidden
 * character is one of / \\ : * ? " < > |; 'dots' is two dots in a row inside a name (one starting with a dot is
 * 'leading-dot', as the server says first).
 */
export type NameProblem = 'forbidden-character' | 'control-character' | 'dots' | 'leading-dot' | 'too-long';

/** Which rule the name breaks; null while it can be used (or is still empty). */
export function nameProblem(state: CreateFileState): NameProblem | null {
    const name = state.name.trim();
    if (name === '') return null;
    // In the server's order, so both name the same rule; the length counted in characters, as the server counts it.
    if ([...name].length > NAME_MAX) return 'too-long';
    if (name.startsWith('.')) return 'leading-dot';
    if (name.includes('..')) return 'dots';
    if (/[/\\:*?"<>|]/.test(name)) return 'forbidden-character';
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001f\u007f]/.test(name)) return 'control-character';
    return null;
}

/** Whether Create may be pressed: a kind, a format, a name that can be used. */
export function createReady(state: CreateFileState): boolean {
    return kindOf(state) !== null && formatOfState(state) !== null && state.name.trim() !== '' && nameProblem(state) === null;
}

/** The request that creates the file, or null while Create is not ready. The server adds the extension. */
export function createRequest(state: CreateFileState): CreateFileRequest | null {
    if (!createReady(state) || state.kind === null || state.format === null) return null;
    return { folder: state.folder, kind: state.kind, format: state.format, name: state.name.trim(), options: state.options };
}

function kindOf(state: CreateFileState): CreatableKind | null {
    return state.kinds.find(k => k.kind === state.kind) ?? null;
}

function formatOf(kind: CreatableKind, format: string): CreatableFormat | null {
    return kind.formats.find(f => f.format === format) ?? null;
}

function formatOfState(state: CreateFileState): CreatableFormat | null {
    const kind = kindOf(state);
    return kind === null || state.format === null ? null : formatOf(kind, state.format);
}

function withoutKnownExtension(typed: string, kind: CreatableKind | null): string {
    if (kind === null) return typed;
    const known = new Set(kind.formats.flatMap(f => [f.extension, ...(f.extensionWhen ?? []).map(w => w.extension)])
        .map(e => e.toLowerCase()));
    // Every known extension at the end goes ("report.docx.docx" is "report"); anything else stays part of the name.
    let name = typed.trimEnd();
    let took = false;
    for (let dot = name.lastIndexOf('.'); dot > 0 && known.has(name.slice(dot + 1).toLowerCase()); dot = name.lastIndexOf('.')) {
        name = name.slice(0, dot);
        took = true;
    }
    return took ? name : typed;
}

/**
 * The kinds a host offers for creating: those whose editor, as the server names it (`opensWith.editor`: today
 * `word`, `spreadsheet`, `code`, `image`), the host has. A file made there then opens there. A kind naming no editor
 * (only a viewer) or one the host does not have is left out; the server's order is kept.
 */
export function kindsThatOpen<K extends Pick<CreatableKind, 'opensWith'>>(
    kinds: ReadonlyArray<K>,
    hasEditor: (editor: string) => boolean,
): K[] {
    return kinds.filter((k) => {
        const editor = k.opensWith?.editor ?? null;
        return editor !== null && hasEditor(editor);
    });
}

