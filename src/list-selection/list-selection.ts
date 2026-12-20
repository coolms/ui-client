/**
 * How a list's actions answer the rows selected, one rule for every admin table: each action in the server's tree says
 * how many rows it works on (`selection`). A row action is drawn always, beside the selection, and is enabled or not by
 * the count; a list action works on none and is always enabled.
 */

/** How many rows an action works on: exactly one, one or more, or none (a list action: Reload, columns, New). */
export type SelectionNeed = 'single' | 'multiple' | 'none';

/** The words when the tree gives none: for an action that wants one row of several, and for any with no row selected. */
export const UNWORDED_SELECT_ONE = 'Select one row';
export const UNWORDED_SELECT_ANY = 'Select a row';

type Meta = Readonly<Record<string, unknown>>;

/** Whether a condition reads the selection (`_selected`, `_selectionCount`): an action that waits for a row. */
function readsSelection(when: unknown): boolean {
    return when !== null && typeof when === 'object' && String((when as Record<string, unknown>)['field'] ?? '').startsWith('_select');
}

/**
 * What an action's tree node says it works on. `multiple` counts only with a route to run per row (`bulk.resource`):
 * without one the page's own handler acts on one row, so it is single. A node that says nothing is single where it waits
 * for a selection (its showWhen reads it), else a list action.
 */
export function selectionNeedOf(meta: Meta): SelectionNeed {
    const said = meta['selection'];
    if (said === 'none') return 'none';
    if (said === 'multiple') {
        const bulk = meta['bulk'];
        return bulk !== null && typeof bulk === 'object' && typeof (bulk as Record<string, unknown>)['resource'] === 'string' ? 'multiple' : 'single';
    }
    if (said === 'single') return 'single';
    return readsSelection(meta['showWhen']) ? 'single' : 'none';
}

/** Whether an action waits only for the selection to be shown: drawn always on a list's bar, and enabled by the count. */
export function shownForSelectionOnly(meta: Meta): boolean {
    return selectionNeedOf(meta) !== 'none' && (meta['showWhen'] === undefined || readsSelection(meta['showWhen']));
}

/** "Select one group" as "Select a group": the words for no row selected, from the tree's words for one of several. */
function anyOf(oneOf: string): string {
    return /^Select one\s/i.test(oneOf) ? oneOf.replace(/^Select one\s/i, 'Select a ') : oneOf;
}

/**
 * Why an action may not run for this many selected rows, or null when it may: one row wanted and none or several
 * selected, or any row wanted and none selected. In the tree's words (`selectionRefusalText`, "Select one group", and
 * for no row its "Select a group" form or `selectionEmptyText`), else the kit's.
 */
export function selectionRefusal(meta: Meta, count: number): string | null {
    const need = selectionNeedOf(meta);
    if (need === 'none') return null;
    const one = typeof meta['selectionRefusalText'] === 'string' && meta['selectionRefusalText'].trim() !== '' ? meta['selectionRefusalText'] : UNWORDED_SELECT_ONE;
    const empty = typeof meta['selectionEmptyText'] === 'string' && meta['selectionEmptyText'].trim() !== '' ? meta['selectionEmptyText'] : anyOf(one);
    if (count < 1) return need === 'single' ? empty : (empty === UNWORDED_SELECT_ONE ? UNWORDED_SELECT_ANY : empty);
    if (need === 'single' && count > 1) return one;
    return null;
}

/** What stands beside the row actions: "1 selected", "3 selected", or nothing with no row selected. */
export function selectedCountLabel(count: number): string | null {
    return count > 0 ? `${count} selected` : null;
}

/** Whether a row's context menu offers this action: with several rows selected only one-or-more actions, else row actions. */
export function offeredInRowMenu(meta: Meta, count: number): boolean {
    const need = selectionNeedOf(meta);
    return count > 1 ? need === 'multiple' : need !== 'none';
}
