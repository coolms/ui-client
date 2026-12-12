/**
 * A dual listbox, without a framework: the items available on one side, those chosen on the other, each side with its
 * own search, its own selection and its own keyboard place. Every operation is a pure function from one state to the
 * next; a wrapper (Angular, React) draws the state and passes the person's clicks and keys in. What moved comes back as
 * an event, so the wrapper can say it, in its own words, to a screen reader.
 */

/** One item: what a person reads (its label, a description line under it), and whether it may move. */
export interface ListboxItem {
    readonly id: string;
    readonly label: string;
    readonly description?: string | null;
    /** Shown, but neither selected nor moved (an item that must stay where it is). */
    readonly fixed?: boolean;
}

export type Side = 'available' | 'chosen';

export interface SideState {
    /** The search typed above the list. */
    readonly search: string;
    /** The items selected for the next move, by id. */
    readonly selected: ReadonlySet<string>;
    /** Where a range selection starts (the last item clicked or moved to without Shift). */
    readonly anchor: string | null;
    /** The item the keyboard is on (a wrapper sets aria-activedescendant to it). */
    readonly active: string | null;
}

export interface DualListboxState {
    /** Every item, in the order both lists show them. */
    readonly items: readonly ListboxItem[];
    /** The ids on the chosen side. */
    readonly chosen: ReadonlySet<string>;
    readonly available: SideState;
    readonly chosenSide: SideState;
}

/** What a move did: the ids moved, in the lists' order, and the side they went to. Empty when nothing moved. */
export interface MoveEvent {
    readonly moved: readonly string[];
    readonly to: Side;
}

export interface Step {
    readonly state: DualListboxState;
    readonly event: MoveEvent | null;
}

const EMPTY_SIDE: SideState = { search: '', selected: new Set(), anchor: null, active: null };

/** The state for these items, with these ids chosen (ids not among the items are left out). */
export function createDualListbox(items: readonly ListboxItem[], chosenIds: Iterable<string>): DualListboxState {
    const known = new Set(items.map((i) => i.id));
    const chosen = new Set([...chosenIds].filter((id) => known.has(id)));
    return { items, chosen, available: EMPTY_SIDE, chosenSide: EMPTY_SIDE };
}

/** The chosen ids, in the items' order: the value a form keeps. */
export function chosenIds(state: DualListboxState): string[] {
    return state.items.filter((i) => state.chosen.has(i.id)).map((i) => i.id);
}

export function sideOf(state: DualListboxState, side: Side): SideState {
    return side === 'available' ? state.available : state.chosenSide;
}

function withSide(state: DualListboxState, side: Side, next: SideState): DualListboxState {
    return side === 'available' ? { ...state, available: next } : { ...state, chosenSide: next };
}

/** Lower case, accents taken off, spaces made one: "Élodie  Ä" and "elodie a" are the same text. */
export function foldText(text: string): string {
    return text.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Whether an item answers a search: every word of it found in the label or the description. */
export function matches(item: ListboxItem, search: string): boolean {
    const words = foldText(search).split(' ').filter((w) => w !== '');
    if (words.length === 0) return true;
    const text = foldText(`${item.label} ${item.description ?? ''}`);
    return words.every((w) => text.includes(w));
}

/** The items a side shows: its own, in order, that answer its search. */
export function visible(state: DualListboxState, side: Side): ListboxItem[] {
    const search = sideOf(state, side).search;
    const own = side === 'chosen';
    return state.items.filter((i) => state.chosen.has(i.id) === own && matches(i, search));
}

/** The items a side would move now: selected, shown, and not fixed. */
export function movable(state: DualListboxState, side: Side): ListboxItem[] {
    const selected = sideOf(state, side).selected;
    return visible(state, side).filter((i) => selected.has(i.id) && i.fixed !== true);
}

/** A new search on a side: the selection keeps only what is still shown, and the keyboard place moves onto the list. */
export function setSearch(state: DualListboxState, side: Side, search: string): DualListboxState {
    const next = withSide(state, side, { ...sideOf(state, side), search });
    return settle(next, side);
}

/** Keeps a side's selection, anchor and keyboard place on what it still shows. */
function settle(state: DualListboxState, side: Side): DualListboxState {
    const shown = visible(state, side);
    const ids = new Set(shown.map((i) => i.id));
    const s = sideOf(state, side);
    const selected = new Set([...s.selected].filter((id) => ids.has(id)));
    const anchor = s.anchor !== null && ids.has(s.anchor) ? s.anchor : null;
    const active = s.active !== null && ids.has(s.active) ? s.active : (shown[0]?.id ?? null);
    return withSide(state, side, { ...s, selected, anchor, active });
}

export interface PickModifiers {
    /** Shift: the range from the anchor to this item. */
    readonly range?: boolean;
    /** Ctrl or Cmd: this item added to or taken from the selection. */
    readonly toggle?: boolean;
}

/** A click on an item: it alone selected; with toggle, added or taken away; with range, the anchor's range to it. */
export function pick(state: DualListboxState, side: Side, id: string, mods: PickModifiers = {}): DualListboxState {
    const shown = visible(state, side);
    const at = shown.findIndex((i) => i.id === id);
    if (at < 0) return state;
    const s = sideOf(state, side);
    let selected: Set<string>;
    let anchor = s.anchor;
    if (mods.range === true && s.anchor !== null && shown.some((i) => i.id === s.anchor)) {
        const from = shown.findIndex((i) => i.id === s.anchor);
        const [lo, hi] = from < at ? [from, at] : [at, from];
        selected = new Set(shown.slice(lo, hi + 1).filter((i) => i.fixed !== true).map((i) => i.id));
    } else if (mods.toggle === true) {
        selected = new Set(s.selected);
        if (selected.has(id)) selected.delete(id);
        else if (shown[at].fixed !== true) selected.add(id);
        anchor = id;
    } else {
        selected = shown[at].fixed === true ? new Set() : new Set([id]);
        anchor = id;
    }
    return withSide(state, side, { ...s, selected, anchor, active: id });
}

/** Every item a side shows selected (Ctrl+A), the fixed ones left out. */
export function selectAll(state: DualListboxState, side: Side): DualListboxState {
    const s = sideOf(state, side);
    const selected = new Set(visible(state, side).filter((i) => i.fixed !== true).map((i) => i.id));
    return withSide(state, side, { ...s, selected });
}

function other(side: Side): Side {
    return side === 'available' ? 'chosen' : 'available';
}

/** Moves these items from a side to the other: they arrive selected there, so a second move takes them back. */
function moveIds(state: DualListboxState, from: Side, ids: readonly string[]): Step {
    if (ids.length === 0) return { state, event: null };
    const to = other(from);
    const chosen = new Set(state.chosen);
    for (const id of ids) {
        if (to === 'chosen') chosen.add(id);
        else chosen.delete(id);
    }
    let next: DualListboxState = { ...state, chosen };
    const target = sideOf(next, to);
    next = withSide(next, to, { ...target, selected: new Set(ids), anchor: ids[0], active: ids[0] });
    next = withSide(next, from, { ...sideOf(next, from), selected: new Set() });
    next = settle(settle(next, from), to);
    const order = state.items.map((i) => i.id).filter((id) => ids.includes(id));
    return { state: next, event: { moved: order, to } };
}

/** The move buttons: the side's selected items (shown, not fixed) go to the other side. */
export function moveSelected(state: DualListboxState, from: Side): Step {
    return moveIds(state, from, movable(state, from).map((i) => i.id));
}

/** "Move all": every item the side shows, the fixed ones staying. */
export function moveAll(state: DualListboxState, from: Side): Step {
    return moveIds(state, from, visible(state, from).filter((i) => i.fixed !== true).map((i) => i.id));
}

/** A double-click on an item: that item alone to the other side. */
export function moveOne(state: DualListboxState, from: Side, id: string): Step {
    const item = visible(state, from).find((i) => i.id === id);
    return item === undefined || item.fixed === true ? { state, event: null } : moveIds(state, from, [id]);
}

export interface KeyInput {
    readonly key: string;
    readonly shift?: boolean;
    /** Ctrl, or Cmd on a Mac. */
    readonly mod?: boolean;
}

/**
 * A key on a side's list, as the dual listbox handles it; `handled` false leaves it to the page.
 *   ArrowUp, ArrowDown   the keyboard place, one item (with Shift, the selection grows with it)
 *   Home, End            the first or last item (with Shift, the range to it)
 *   Space                the item under the keyboard selected or not
 *   Enter                the selection, or the item under the keyboard, to the other side
 *   Delete, Backspace    on the chosen side, as Enter: back to the available side
 *   Ctrl+A               every item shown selected
 */
export function key(state: DualListboxState, side: Side, input: KeyInput): Step & { readonly handled: boolean } {
    const shown = visible(state, side);
    const s = sideOf(state, side);
    const at = s.active === null ? -1 : shown.findIndex((i) => i.id === s.active);
    const go = (to: number): DualListboxState => {
        if (shown.length === 0) return state;
        const target = shown[Math.max(0, Math.min(shown.length - 1, to))];
        if (input.shift === true) return pick(withSide(state, side, { ...s, anchor: s.anchor ?? s.active ?? target.id }), side, target.id, { range: true });
        return withSide(state, side, { ...s, active: target.id, anchor: target.id });
    };
    switch (input.key) {
        case 'ArrowDown': return { state: go(at < 0 ? 0 : at + 1), event: null, handled: true };
        case 'ArrowUp': return { state: go(at < 0 ? 0 : at - 1), event: null, handled: true };
        case 'Home': return { state: go(0), event: null, handled: true };
        case 'End': return { state: go(shown.length - 1), event: null, handled: true };
        case ' ':
            return s.active === null ? { state, event: null, handled: true }
                : { state: pick(state, side, s.active, { toggle: true }), event: null, handled: true };
        case 'Enter': return { ...enter(state, side), handled: true };
        case 'Delete':
        case 'Backspace':
            return side === 'chosen' ? { ...enter(state, side), handled: true } : { state, event: null, handled: false };
        case 'a':
        case 'A':
            return input.mod === true ? { state: selectAll(state, side), event: null, handled: true } : { state, event: null, handled: false };
        default: return { state, event: null, handled: false };
    }
}

/** Enter: the selection to the other side, or the item under the keyboard when nothing is selected. */
function enter(state: DualListboxState, side: Side): Step {
    if (movable(state, side).length > 0) return moveSelected(state, side);
    const active = sideOf(state, side).active;
    return active === null ? { state, event: null } : moveOne(state, side, active);
}
