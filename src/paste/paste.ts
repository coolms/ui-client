/**
 * What a paste into a message carries to attach, without a framework: the files on the clipboard (a screenshot, an
 * image copied from a page or an app, a file copied in a file manager), each once and in order. When there are any, the
 * composer attaches them through its upload and takes the paste over, so the field gets no image markup and no file
 * name as text. A paste without files is text, and the field takes it as ever.
 */

/** A file as a clipboard gives it (a browser `File`, or a stand-in in a test). */
export interface PastedFile {
    readonly name: string;
    readonly type: string;
    readonly size: number;
}

/** One entry of a clipboard's `items`. */
export interface PastedItem<F extends PastedFile = PastedFile> {
    readonly kind: string;
    readonly type: string;
    getAsFile(): F | null;
}

/** The parts of a `DataTransfer` the paste is read from. */
export interface PastedData<F extends PastedFile = PastedFile> {
    readonly files?: ArrayLike<F> | null;
    readonly items?: ArrayLike<PastedItem<F>> | null;
}

/**
 * The files a paste carries, in order, none twice. Browsers differ in where they put a pasted file: some fill `files`,
 * some only `items` (of kind `file`), some both with the same file; both are read and the doubles dropped.
 */
export function pastedFiles<F extends PastedFile>(data: PastedData<F> | null | undefined): F[] {
    if (data === null || data === undefined) {
        return [];
    }
    const found: F[] = [];
    const seen = new Set<F>();
    const seenShape = new Set<string>();
    const take = (file: F | null): void => {
        if (file === null || seen.has(file)) {
            return;
        }
        // The same file may come twice as two objects: one from `files`, one from `items`.
        const shape = `${file.name}\u0000${file.type}\u0000${file.size}`;
        if (seenShape.has(shape)) {
            return;
        }
        seen.add(file);
        seenShape.add(shape);
        found.push(file);
    };
    for (const file of Array.from(data.files ?? [])) {
        take(file);
    }
    for (const item of Array.from(data.items ?? [])) {
        if (item.kind === 'file') {
            take(item.getAsFile());
        }
    }
    return found;
}

/** Whether a file is an image, by its type, as the input shows it: a thumbnail rather than a row with its name. */
export function isImageFile(file: { readonly type: string } | { readonly mimeType: string }): boolean {
    const type = 'type' in file ? file.type : file.mimeType;
    return /^image\//i.test(type ?? '');
}
