/**
 * The side panel of an editor, without a framework: what a person picks from beside the page (the styles of a text, the
 * functions of a spreadsheet, the tools of a picture). One panel for every editor: it draws its entries as tiles (a
 * picture or a sample above, the name below), as a list (the picture left, the name right) or as icons only; it is found
 * by a search, dragged wider and narrower, walked with the arrow keys, and stays as the person left it. The editor says
 * what stands in it and answers a press; the kit draws it; this holds the rules.
 */
import { foldText, matches } from '../dual-listbox/dual-listbox.js';

/** How the entries are drawn. */
export type SidePanelMode = 'tiles' | 'list' | 'icons';

/** The modes, in the order the switch at the panel's top offers them. */
export const SIDE_PANEL_MODES: readonly SidePanelMode[] = ['tiles', 'list', 'icons'];

/** One thing a person can pick. An editor adds what it needs to answer the press. */
export interface SidePanelEntry {
    readonly id: string;
    readonly name: string;
    /** One sentence on what it does: under the name in the list, in the tooltip where the name stands alone; the search looks into it. */
    readonly says?: string;
    /** More about it for whoever points at it, such as how a function is written. */
    readonly hint?: string;
    /** The heading it stands under; entries of one group follow each other. */
    readonly group?: string;
}

/** The entries under one heading; `null` for those that name none. */
export interface SidePanelGroup<E extends SidePanelEntry> {
    readonly group: string | null;
    readonly entries: readonly E[];
}

/** How wide the panel may be, in pixels. */
export interface SidePanelRange {
    readonly min: number;
    readonly max: number;
    /** The width when nobody chose another. */
    readonly start: number;
    /** The width with icons only, where a short word stands for an entry in place of a picture. */
    readonly icons?: number;
}

/** What a panel of entries takes; a panel that holds forms as well passes a wider one. */
export const SIDE_PANEL_RANGE: SidePanelRange = { min: 220, max: 480, start: 280 };

/** The width of a panel that shows icons only, unless its range names another: one column, and no edge to drag. */
export const SIDE_PANEL_ICONS_WIDTH = 56;

/** How far one arrow key moves the panel's edge. */
export const SIDE_PANEL_KEY_STEP = 16;

/** What the page keeps beside the panel, at least; with less left the panel is a sheet from below. */
export const SIDE_PANEL_LEAVES = 480;

/** How the person left the panel. */
export interface SidePanelState {
    readonly open: boolean;
    readonly mode: SidePanelMode;
    readonly width: number;
}

/** A width within the range, in whole pixels; what is no width is the one to start with. */
export function clampPanelWidth(width: number, range: SidePanelRange = SIDE_PANEL_RANGE): number {
    if (!Number.isFinite(width)) return range.start;
    return Math.round(Math.min(range.max, Math.max(range.min, width)));
}

/**
 * How the panel opens: as the person left it, where that was kept, and as the editor starts it otherwise. What was kept
 * is read value by value, so one that is missing or no longer known does not lose the others.
 */
export function readSidePanel(kept: unknown, start: SidePanelMode, range: SidePanelRange = SIDE_PANEL_RANGE): SidePanelState {
    const was = (typeof kept === 'object' && kept !== null ? kept : {}) as Record<string, unknown>;
    return {
        open: was['open'] === true,
        mode: SIDE_PANEL_MODES.find((mode) => mode === was['mode']) ?? start,
        width: typeof was['width'] === 'number' ? clampPanelWidth(was['width'], range) : range.start,
    };
}

/** Whether the panel stands beside the page in this much room; a sheet from below otherwise, as on a phone. */
export function standsBeside(room: number, range: SidePanelRange = SIDE_PANEL_RANGE): boolean {
    return room >= range.min + SIDE_PANEL_LEAVES;
}

/** The mode it is drawn in: as chosen beside the page; a sheet is always a list, whose lines a finger can hit and read. */
export function shownMode(state: SidePanelState, beside: boolean): SidePanelMode {
    return beside ? state.mode : 'list';
}

/**
 * The width it is drawn with beside the page: as chosen, but never so wide that the page has less than it needs. The
 * chosen width is kept, so it comes back when there is room again.
 */
export function shownWidth(state: SidePanelState, room: number, range: SidePanelRange = SIDE_PANEL_RANGE): number {
    if (state.mode === 'icons') return range.icons ?? SIDE_PANEL_ICONS_WIDTH;
    return Math.max(range.min, Math.min(clampPanelWidth(state.width, range), Math.floor(room - SIDE_PANEL_LEAVES)));
}

/**
 * The width a key on the panel's edge gives, or null for a key that is not one of the edge's. The arrow that points away
 * from the panel widens it; Home and End go to the limits, Enter back to the width to start with.
 */
export function widthByKey(key: string, width: number, side: 'left' | 'right', range: SidePanelRange = SIDE_PANEL_RANGE): number | null {
    const [wider, narrower] = side === 'right' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
    switch (key) {
        case wider: return clampPanelWidth(width + SIDE_PANEL_KEY_STEP, range);
        case narrower: return clampPanelWidth(width - SIDE_PANEL_KEY_STEP, range);
        case 'Home': return range.min;
        case 'End': return range.max;
        case 'Enter': return range.start;
        default: return null;
    }
}

/**
 * The entries that answer a search, the likeliest first: the one whose name it is, those whose name begins with it, those
 * with it inside the name, then those that say it in their sentence; within each in the editor's order. Every word has to
 * be found; letters without their case and accents. An empty search answers with all of them, untouched.
 */
export function findEntries<E extends SidePanelEntry>(entries: readonly E[], search: string): readonly E[] {
    const wanted = foldText(search);
    if (wanted === '') return entries;
    const rank = (entry: E): number => {
        const name = foldText(entry.name);
        if (name === wanted) return 0;
        if (name.startsWith(wanted)) return 1;
        return matches({ id: entry.id, label: entry.name }, search) ? 2 : 3;
    };
    return entries
        .filter((entry) => matches({ id: entry.id, label: entry.name, description: entry.says }, search))
        .map((entry) => ({ entry, at: rank(entry) }))
        .sort((a, b) => a.at - b.at)
        .map(({ entry }) => entry);
}

/** The entries under their headings, each heading once, in the order the editor gave them. */
export function groupEntries<E extends SidePanelEntry>(entries: readonly E[]): readonly SidePanelGroup<E>[] {
    const groups = new Map<string | null, E[]>();
    for (const entry of entries) {
        const group = entry.group ?? null;
        const members = groups.get(group);
        if (members === undefined) groups.set(group, [entry]);
        else members.push(entry);
    }
    return [...groups].map(([group, members]) => ({ group, entries: members }));
}

/**
 * The entry a key moves to, or null when the key does not move here. `tops` says for each entry where its row stands as
 * drawn (its offset from the top), so it holds for a list, for tiles, and for tiles under headings alike. Up and down go
 * to the same place of the next row, or to its last entry where that row is shorter; left and right by one, and nowhere
 * in a list; Home and End to the first and the last. It stops at both ends, so a person who holds a key does not go round.
 * With no entry chosen (`at` is -1, or an entry a search has taken away since) the keys that go on begin at the first
 * one, and those that go back move nowhere.
 */
export function entryByKey(key: string, at: number, tops: readonly number[]): number | null {
    const last = tops.length - 1;
    if (last < 0) return null;
    const rows: number[][] = [];
    tops.forEach((top, i) => {
        if (i > 0 && top === tops[i - 1]) rows[rows.length - 1]!.push(i);
        else rows.push([i]);
    });
    const beside = rows.some((members) => members.length > 1);
    const row = rows.findIndex((members) => members.includes(at));
    if (row < 0) {
        if (key === 'End') return last;
        return key === 'ArrowDown' || key === 'Home' || (key === 'ArrowRight' && beside) ? 0 : null;
    }
    const inRow = (n: number): number => {
        const members = rows[n];
        return members === undefined ? at : members[Math.min(members.length - 1, rows[row]!.indexOf(at))]!;
    };
    switch (key) {
        case 'ArrowDown': return inRow(row + 1);
        case 'ArrowUp': return inRow(row - 1);
        case 'ArrowRight': return beside ? Math.min(last, at + 1) : null;
        case 'ArrowLeft': return beside ? Math.max(0, at - 1) : null;
        case 'Home': return 0;
        case 'End': return last;
        default: return null;
    }
}
