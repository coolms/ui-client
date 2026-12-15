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
    /** The chosen ids in the order the chosen list shows them: the items' order, or the person's when orderable. */
    readonly order: readonly string[];
    /** The chosen list keeps an order the person sets (where order means priority); off, it follows the items. */
    readonly orderable: boolean;
    readonly available: SideState;
    readonly chosenSide: SideState;
}

/** What a move did: the ids moved, in the lists' order, and the side they went to. Empty when nothing moved. */
export interface MoveEvent {
    readonly moved: readonly string[];
    readonly to: Side;
    /** The ids changed place within the chosen list, not sides. */
    readonly reordered?: boolean;
}

export interface Step {
    readonly state: DualListboxState;
    readonly event: MoveEvent | null;
}

const EMPTY_SIDE: SideState = { search: '', selected: new Set(), anchor: null, active: null };

export interface DualListboxOptions {
    /** The chosen list keeps the order given and the order the person sets (default off). */
    readonly orderable?: boolean;
}

/**
 * The state for these items, with these ids chosen (ids not among the items are left out). Orderable, the chosen list
 * starts in the order the ids are given; otherwise in the items' order.
 */
export function createDualListbox(items: readonly ListboxItem[], chosenIds: Iterable<string>, options: DualListboxOptions = {}): DualListboxState {
    const known = new Set(items.map((i) => i.id));
    const given = [...new Set([...chosenIds].filter((id) => known.has(id)))];
    const chosen = new Set(given);
    const orderable = options.orderable === true;
    const order = orderable ? given : items.filter((i) => chosen.has(i.id)).map((i) => i.id);
    return { items, chosen, order, orderable, available: EMPTY_SIDE, chosenSide: EMPTY_SIDE };
}

/** The chosen ids, in the chosen list's order: the value a form keeps. */
export function chosenIds(state: DualListboxState): string[] {
    return [...state.order];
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
    if (side === 'chosen') {
        const byId = new Map(state.items.map((i) => [i.id, i]));
        return state.order.map((id) => byId.get(id)!).filter((i) => matches(i, search));
    }
    return state.items.filter((i) => !state.chosen.has(i.id) && matches(i, search));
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

/**
 * The chosen order with `ids` placed before `before` (null: at the end). Not orderable, the items' order wins and
 * `before` is not used.
 */
function placed(state: DualListboxState, chosen: ReadonlySet<string>, ids: readonly string[], before: string | null): string[] {
    if (!state.orderable) return state.items.filter((i) => chosen.has(i.id)).map((i) => i.id);
    const moving = new Set(ids);
    const rest = state.order.filter((id) => !moving.has(id) && chosen.has(id));
    const at = before === null ? -1 : rest.indexOf(before);
    const inOrder = [...ids];
    return at < 0 ? [...rest, ...inOrder] : [...rest.slice(0, at), ...inOrder, ...rest.slice(at)];
}

/**
 * Where rows arriving on the chosen side may go: after its last fixed row, where the buttons put them, so no order is
 * reachable by a drop that the keys cannot reach. A line inside that part is kept; one above it moves to its start.
 */
function arrival(state: DualListboxState, ids: readonly string[], before: string | null): string | null {
    const fixed = new Set(state.items.filter((i) => i.fixed === true).map((i) => i.id));
    const lastFixed = [...state.order].reverse().find((id) => fixed.has(id));
    if (lastFixed === undefined || before === null) return before;
    const fence = state.order.indexOf(lastFixed);
    if (state.order.indexOf(before) > fence) return before;
    const moving = new Set(ids);
    return state.order.slice(fence + 1).find((id) => !moving.has(id)) ?? null;
}

/** Moves these items from a side to the other: they arrive selected there, so a second move takes them back. */
function moveIds(state: DualListboxState, from: Side, ids: readonly string[], before: string | null = null): Step {
    if (ids.length === 0) return { state, event: null };
    const to = other(from);
    const chosen = new Set(state.chosen);
    for (const id of ids) {
        if (to === 'chosen') chosen.add(id);
        else chosen.delete(id);
    }
    const order = to === 'chosen' ? placed(state, chosen, ids, arrival(state, ids, before)) : state.order.filter((id) => chosen.has(id));
    let next: DualListboxState = { ...state, chosen, order };
    const target = sideOf(next, to);
    next = withSide(next, to, { ...target, selected: new Set(ids), anchor: ids[0], active: ids[0] });
    next = withSide(next, from, { ...sideOf(next, from), selected: new Set() });
    next = settle(settle(next, from), to);
    const moved = state.items.map((i) => i.id).filter((id) => ids.includes(id));
    return { state: next, event: { moved, to } };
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
    readonly alt?: boolean;
}

/**
 * A key on a side's list, as the dual listbox handles it; `handled` false leaves it to the page.
 *   ArrowUp, ArrowDown   the keyboard place, one item (with Shift, the selection grows with it)
 *   Home, End            the first or last item (with Shift, the range to it)
 *   Space                the item under the keyboard selected or not
 *   Enter                the selection, or the item under the keyboard, to the other side
 *   Delete, Backspace    on the chosen side, as Enter: back to the available side
 *   Ctrl+A               every item shown selected
 *   Alt+ArrowUp/Down     on an orderable chosen side, the selection one place up or down
 *   Alt+Home/End         on an orderable chosen side, the selection first or last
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
    if (input.alt === true) {
        const where = ({ ArrowUp: 'up', ArrowDown: 'down', Home: 'first', End: 'last' } as const)[input.key as 'ArrowUp'];
        if (where === undefined || side !== 'chosen' || !state.orderable) return { state, event: null, handled: false };
        return { ...reorder(state, where), handled: true };
    }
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

/**
 * The rows a drag from `id` carries: the side's selection (shown, not fixed) when `id` is in it, otherwise `id` alone;
 * nothing when `id` is fixed or not shown on that side. In the side's order.
 */
export function dragged(state: DualListboxState, side: Side, id: string): string[] {
    const item = visible(state, side).find((i) => i.id === id);
    if (item === undefined || item.fixed === true) return [];
    const selection = movable(state, side).map((i) => i.id);
    return selection.includes(id) ? selection : [id];
}

/**
 * A drop: `ids` dragged from a side, let go on a side, the drop line before the row `before` (null: after the last).
 * To the other side, a move as the buttons make it, placed at the line when the chosen list is orderable. On the same
 * side, a new order only when the chosen list is orderable, never past a fixed row (a drop beyond one lands at
 * it); otherwise nothing changes.
 */
export function drop(state: DualListboxState, from: Side, ids: readonly string[], to: Side, before: string | null): Step {
    const carried = ids.filter((id) => visible(state, from).some((i) => i.id === id && i.fixed !== true));
    if (carried.length === 0) return { state, event: null };
    if (from !== to) return moveIds(state, from, carried, before);
    // The available list has no order of its own; a chosen list that is not orderable keeps the items' order.
    if (to !== 'chosen') return { state, event: null };
    const moving = new Set(carried);
    let line = before;
    if (line !== null && moving.has(line)) {
        const after = state.order.slice(state.order.indexOf(line)).find((id) => !moving.has(id));
        line = after ?? null;
    }
    // A fixed row stays where it is: a drop beyond one lands at it, as reorder's first and last do.
    const fixed = new Set(state.items.filter((i) => i.fixed === true).map((i) => i.id));
    const first = state.order.indexOf(carried[0]), last = state.order.indexOf(carried[carried.length - 1]);
    const fenceUp = state.order.slice(0, first).reverse().find((id) => fixed.has(id));
    const fenceDown = state.order.slice(last + 1).find((id) => fixed.has(id));
    const target = line === null ? state.order.length : state.order.indexOf(line);
    if (fenceUp !== undefined && target <= state.order.indexOf(fenceUp)) {
        const rest = state.order.filter((id) => !moving.has(id));
        line = rest[rest.indexOf(fenceUp) + 1] ?? null;
    } else if (fenceDown !== undefined && target > state.order.indexOf(fenceDown)) {
        line = fenceDown;
    }
    const order = placed(state, state.chosen, carried, line);
    if (order.every((id, i) => id === state.order[i])) return { state, event: null };
    const next = withSide({ ...state, order }, 'chosen', { ...state.chosenSide, selected: new Set(carried), anchor: carried[0], active: carried[0] });
    return { state: next, event: { moved: carried, to: 'chosen', reordered: true } };
}

/**
 * The chosen side's selection moved within an orderable chosen list: each selected row one place up or down (the
 * gaps between them kept), or all of them first or last, together; never past a fixed row. The same as a drop, for a keyboard, a screen reader or one finger; on a
 * list that is not orderable, or with nothing selected, nothing changes.
 */
export function reorder(state: DualListboxState, where: 'up' | 'down' | 'first' | 'last'): Step {
    if (!state.orderable) return { state, event: null };
    const picked = new Set(movable(state, 'chosen').map((i) => i.id));
    const ids = state.order.filter((id) => picked.has(id));
    if (ids.length === 0) return { state, event: null };
    const rest = state.order.filter((id) => !picked.has(id));
    const fixed = new Set(state.items.filter((i) => i.fixed === true).map((i) => i.id));
    const first = state.order.indexOf(ids[0]), last = state.order.indexOf(ids[ids.length - 1]);
    // A fixed row stays where it is: the selection never moves past one.
    const fenceUp = state.order.slice(0, first).reverse().find((id) => fixed.has(id));
    const fenceDown = state.order.slice(last + 1).find((id) => fixed.has(id));
    let before: string | null;
    if (where === 'first') before = fenceUp === undefined ? (rest[0] ?? null) : (rest[rest.indexOf(fenceUp) + 1] ?? null);
    else if (where === 'last') before = fenceDown ?? null;
    else {
        // One place each, the gaps between selected rows kept; nothing moves when the leading row cannot.
        const order = [...state.order];
        const step = where === 'up' ? -1 : 1;
        const lead = where === 'up' ? first : last;
        const blocker = order[lead + step];
        if (blocker === undefined || fixed.has(blocker)) return { state, event: null };
        const at = (i: number): number => (where === 'up' ? i : order.length - 1 - i);
        for (let k = 0; k < order.length; k++) {
            const i = at(k), j = i + step;
            if (picked.has(order[i]) && j >= 0 && j < order.length && !fixed.has(order[j])) {
                [order[i], order[j]] = [order[j], order[i]];
            }
        }
        const next = withSide({ ...state, order }, 'chosen', { ...state.chosenSide });
        return { state: next, event: { moved: ids, to: 'chosen', reordered: true } };
    }
    return drop(state, 'chosen', ids, 'chosen', before);
}

