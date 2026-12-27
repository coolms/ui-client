/**
 * One toolbar row, never two: how many of a toolbar's entries, in order, fit the row's width, the rest going into a
 * "..." menu at the row's end. Every toolbar that keeps one row (the chat's format bar, the Word and Excel editors'
 * row) cuts it here, by this rule, so they all cut at the same place. No DOM: the host measures its entries and the
 * row and passes the widths.
 */

/** What the host measured: each entry's width in order, the group each belongs to, the row's width and the gaps. */
export interface ToolbarRow {
    /** Each entry's width, in the order the row draws them. */
    readonly widths: readonly number[];
    /** Each entry's group, in the same order; entries of one group stay together where the row allows. */
    readonly groups?: readonly string[];
    /** The width the row may take. */
    readonly row: number;
    /** The "..." button's width. */
    readonly more: number;
    /** The space between two entries of one group. */
    readonly gap?: number;
    /** The space between two groups, and before the "..." button. */
    readonly groupGap?: number;
}

/** The width the first `count` entries take, with their gaps. */
function spanOf(input: ToolbarRow, count: number): number {
    const gap = input.gap ?? 0;
    const groupGap = input.groupGap ?? gap;
    let width = 0;
    for (let i = 0; i < count; i += 1) {
        if (i > 0) width += input.groups !== undefined && input.groups[i] !== input.groups[i - 1] ? groupGap : gap;
        width += input.widths[i] ?? 0;
    }
    return width;
}

/**
 * How many entries, from the first, stay in the row. All of them when they fit without the "..." button. Otherwise as
 * many as fit beside it, cut at the end of a group when that keeps at least one entry in the row (a group is not split
 * while a whole group can go to the menu instead); when not even one entry fits beside the button, none: everything is
 * in the menu.
 */
export function fittingEntries(input: ToolbarRow): number {
    const total = input.widths.length;
    if (total === 0) return 0;
    if (spanOf(input, total) <= input.row) return total;
    const groupGap = input.groupGap ?? input.gap ?? 0;
    const room = input.row - input.more - groupGap;
    let fit = 0;
    while (fit < total && spanOf(input, fit + 1) <= room) fit += 1;
    if (fit === 0 || input.groups === undefined) return fit;
    // Back to the end of the last whole group, when one ends inside what fits.
    for (let cut = fit; cut > 0; cut -= 1) {
        if (input.groups[cut] !== input.groups[cut - 1]) return cut;
    }
    return fit;
}

/** A row whose tools leave in an order of their own, not from its end. */
export interface LeavingRow extends ToolbarRow {
    /**
     * The groups that go to the "..." menu when the row has no room, the first one first: the rare ones. A group named
     * nowhere here goes after all of these, the last of the row first, so what is used most is best left out.
     */
    readonly leaves?: readonly string[];
}

/**
 * For each entry whether it stays in the row. Whole groups leave, one after another, until the rest fits beside the "..."
 * button. When not even the last group fits by itself, as many of its entries stay as do. Without `leaves` it is the
 * same cut as `fittingEntries`.
 */
export function stayingEntries(input: LeavingRow): readonly boolean[] {
    const { widths, groups, leaves } = input;
    if (groups === undefined || leaves === undefined || leaves.length === 0) {
        const fit = fittingEntries(input);
        return widths.map((_width, i) => i < fit);
    }
    if (spanOf(input, widths.length) <= input.row) return widths.map(() => true);

    const room = input.row - input.more - (input.groupGap ?? input.gap ?? 0);
    const inRow = [...new Set(groups)];
    const going = [...leaves.filter((group) => inRow.includes(group)), ...inRow.filter((group) => !leaves.includes(group)).reverse()];
    const staying = new Set(inRow);
    const only = (kept: (index: number) => boolean): ToolbarRow => ({
        ...input, widths: widths.filter((_width, i) => kept(i)), groups: groups.filter((_group, i) => kept(i)),
    });
    for (const group of going.slice(0, -1)) {
        staying.delete(group);
        const left = only((i) => staying.has(groups[i] ?? ''));
        if (spanOf(left, left.widths.length) <= room) return groups.map((name) => staying.has(name));
    }

    const last = going[going.length - 1];
    let fit = 0;
    const alone = only((i) => groups[i] === last);
    while (fit < alone.widths.length && spanOf(alone, fit + 1) <= room) fit += 1;
    let seen = 0;
    return groups.map((name) => name === last && ++seen <= fit);
}

/** A tab over a toolbar row; one that comes with what is selected (a table, a picture) is `contextual`. */
export interface ToolbarTab {
    readonly name: string;
    readonly contextual?: boolean;
}

/**
 * The tab whose tools are shown. A tab that appears leaves the one in use where it is, unless it is the one a person chose last:
 * the next table finds its tools as the table before left them. When the one in use goes with what was selected, the lasting tab
 * chosen before it is shown again, or the first one.
 */
export function tabInUse(tabs: readonly ToolbarTab[], chosen: string | null, chosenBefore: string | null): string | null {
    const there = (name: string | null): boolean => name !== null && tabs.some((tab) => tab.name === name);
    if (there(chosen)) return chosen;
    if (there(chosenBefore)) return chosenBefore;
    return (tabs.find((tab) => tab.contextual !== true) ?? tabs[0])?.name ?? null;
}
