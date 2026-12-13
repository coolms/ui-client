/**
 * Each conversation's unsent draft, kept while another is open, without a framework: the composer of the one left keeps
 * its draft, the one opened shows its own or an empty one; a draft with nothing in it is not kept; a send forgets its
 * draft only while the draft still holds what was sent, so what was written during the send stays; a file that finished
 * uploading after its conversation was left goes into that conversation's draft. The draft is the host's own shape
 * (text, files, a quote, mentions); the core keeps it by a key the host builds (`draftKey`).
 */

/** Every kept draft by its key. */
export interface DraftsState<T> {
    readonly byKey: ReadonlyMap<string, T>;
}

/** What the core needs to know about the host's draft. */
export interface DraftRules<T> {
    /** The draft of a conversation that has none. */
    readonly empty: T;
    /** Whether a draft holds nothing worth keeping (no text a person wrote, no file, no quote). */
    readonly isEmpty: (draft: T) => boolean;
}

/** The key of a conversation's composer, or of a thread's composer in it. */
export function draftKey(conversationId: string, threadRootId?: string | null): string {
    return threadRootId ? `c:${conversationId}/t:${threadRootId}` : `c:${conversationId}`;
}

export function createDrafts<T>(): DraftsState<T> {
    return { byKey: new Map() };
}

/** Keeps a composer's draft; one with nothing in it is forgotten instead. */
export function keepDraft<T>(state: DraftsState<T>, key: string, draft: T, rules: DraftRules<T>): DraftsState<T> {
    const byKey = new Map(state.byKey);
    if (rules.isEmpty(draft)) {
        if (!byKey.has(key)) {
            return state;
        }
        byKey.delete(key);
    } else {
        byKey.set(key, draft);
    }
    return { byKey };
}

/** The draft kept for a composer, or the empty one. */
export function draftOf<T>(state: DraftsState<T>, key: string | null, rules: DraftRules<T>): T {
    return (key === null ? undefined : state.byKey.get(key)) ?? rules.empty;
}

/**
 * Forgets a composer's kept draft after a send, only while it is still what was sent (`isSent` compares the kept draft
 * with it); a draft written during the send stays.
 */
export function forgetDraftIfStill<T>(state: DraftsState<T>, key: string, isSent: (kept: T) => boolean): DraftsState<T> {
    const kept = state.byKey.get(key);
    if (kept === undefined || !isSent(kept)) {
        return state;
    }
    const byKey = new Map(state.byKey);
    byKey.delete(key);
    return { byKey };
}

/**
 * Changes a composer's kept draft (or its empty one) and keeps the result: a file that finished uploading after its
 * conversation was left, `draft => ({ ...draft, files: [...draft.files, file] })`.
 */
export function changeDraft<T>(state: DraftsState<T>, key: string, change: (draft: T) => T, rules: DraftRules<T>): DraftsState<T> {
    return keepDraft(state, key, change(draftOf(state, key, rules)), rules);
}

/** Forgets a composer's kept draft, whatever it holds: its conversation was left or deleted. */
export function forgetDraft<T>(state: DraftsState<T>, key: string): DraftsState<T> {
    if (!state.byKey.has(key)) {
        return state;
    }
    const byKey = new Map(state.byKey);
    byKey.delete(key);
    return { byKey };
}
