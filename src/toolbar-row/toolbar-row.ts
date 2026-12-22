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
