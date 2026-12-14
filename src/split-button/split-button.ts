/**
 * A split button, without a framework: one primary action that always works with one press, and an arrow that opens
 * a menu of the further actions (never the primary one). The core says what to draw (whether the menu is open, which
 * item is active, each item's state) and what was chosen; the host runs the action, words the reasons and places the
 * menu. An empty menu means no arrow at all.
 *
 * Accessible drawing, the same in every host: the primary is a plain button; the arrow is a button with
 * aria-haspopup="menu" and aria-expanded; the menu has role="menu" and each item role="menuitem", with
 * aria-disabled on a disabled one and aria-activedescendant (or focus) on the active one.
 */

/** One further action in the menu. */
export interface SplitButtonItem {
    readonly id: string;
    readonly label: string;
    /** Why it cannot be run now, the host's words; set, the item is drawn disabled and cannot be chosen. */
    readonly disabledReason?: string | null;
}

/** What the split button holds. */
export interface SplitButtonState {
    readonly primary: string;
    readonly items: ReadonlyArray<SplitButtonItem>;
    readonly open: boolean;
    /** The active item's index while the menu is open; null when none is (every item disabled). */
    readonly active: number | null;
    /** Letters typed in quick succession, for type-ahead. */
    readonly typed: string;
    /** Why the primary action cannot be run now, the host's words; set, a press answers 'refused' to show it. */
    readonly primaryReason: string | null;
    /**
     * Where focus goes now that the menu has closed: back to the arrow (Escape, a press outside), to the primary
     * (an item chosen); null when the host moves nothing (Tab lets focus move on). The host moves it and forgets it.
     */
    readonly focus: 'arrow' | 'primary' | null;
}

/** A key the core answers while the menu is open, or on the arrow. */
export type SplitButtonKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End' | 'Enter' | ' ' | 'Escape' | 'Tab';

/** What a key or a press asks of the host: nothing, the primary action, or one item. */
export type SplitButtonAnswer =
    | { readonly kind: 'none' }
    | { readonly kind: 'primary' }
    | { readonly kind: 'refused'; readonly reason: string }
    | { readonly kind: 'item'; readonly id: string };

const NONE: SplitButtonAnswer = { kind: 'none' };

/** The split button closed, with the primary action and the further ones; the primary is never listed in the menu. */
export function createSplitButton(
    primary: string,
    items: ReadonlyArray<SplitButtonItem>,
    primaryReason: string | null = null,
): SplitButtonState {
    return {
        primary,
        items: items.filter(i => i.id !== primary),
        open: false,
        active: null,
        typed: '',
        primaryReason: primaryReason === '' ? null : primaryReason,
        focus: null,
    };
}

/** Whether the arrow is drawn at all: only when there are further actions. */
export function hasMenu(state: SplitButtonState): boolean {
    return state.items.length > 0;
}

/** Whether an item can be chosen. */
export function itemEnabled(item: SplitButtonItem): boolean {
    return item.disabledReason === undefined || item.disabledReason === null || item.disabledReason === '';
}

/**
 * The primary button pressed: its action, always one press, with the menu closed; a refused primary answers its
 * reason instead, for the host to show (the button is still pressable, so the reason can be read).
 */
export function pressPrimary(state: SplitButtonState): [SplitButtonState, SplitButtonAnswer] {
    const closed = close(state, null);
    return state.primaryReason === null
        ? [closed, { kind: 'primary' }]
        : [closed, { kind: 'refused', reason: state.primaryReason }];
}

/** The arrow pressed: the menu opens on its first enabled item, or closes when open. */
export function toggleMenu(state: SplitButtonState): SplitButtonState {
    if (state.open) return close(state, 'arrow');
    return hasMenu(state) ? { ...state, open: true, active: firstEnabled(state.items), typed: '', focus: null } : state;
}

/** The menu closed: by default as a press outside closes it, focus back to the arrow. */
export function close(state: SplitButtonState, focus: 'arrow' | 'primary' | null = 'arrow'): SplitButtonState {
    return { ...state, open: false, active: null, typed: '', focus: state.open ? focus : null };
}

/** The host has moved focus where {@link SplitButtonState.focus} said. */
export function focusMoved(state: SplitButtonState): SplitButtonState {
    return { ...state, focus: null };
}

/** An item pressed: chosen when enabled (the menu closes); a disabled one changes nothing. */
export function chooseItem(state: SplitButtonState, id: string): [SplitButtonState, SplitButtonAnswer] {
    const item = state.items.find(i => i.id === id);
    if (item === undefined || !itemEnabled(item)) return [state, NONE];
    return [close(state, 'primary'), { kind: 'item', id }];
}

/**
 * A key, on the arrow or in the open menu. Closed, ArrowDown, ArrowUp, Enter and Space on the arrow open the menu
 * (ArrowUp on its last enabled item). Open, the arrows and Home/End move the active item over enabled ones only,
 * wrapping; Enter and Space choose it; Escape and Tab close.
 */
export function pressKey(state: SplitButtonState, key: SplitButtonKey): [SplitButtonState, SplitButtonAnswer] {
    if (!state.open) {
        if (!hasMenu(state)) return [state, NONE];
        if (key === 'ArrowDown' || key === 'Enter' || key === ' ') return [{ ...toggleMenu(state) }, NONE];
        if (key === 'ArrowUp') return [{ ...state, open: true, active: lastEnabled(state.items), typed: '', focus: null }, NONE];
        return [state, NONE];
    }
    switch (key) {
        case 'ArrowDown': return [{ ...state, active: step(state, 1), typed: '' }, NONE];
        case 'ArrowUp': return [{ ...state, active: step(state, -1), typed: '' }, NONE];
        case 'Home': return [{ ...state, active: firstEnabled(state.items), typed: '' }, NONE];
        case 'End': return [{ ...state, active: lastEnabled(state.items), typed: '' }, NONE];
        case 'Enter':
        case ' ': {
            const item = state.active === null ? undefined : state.items[state.active];
            return item === undefined ? [state, NONE] : chooseItem(state, item.id);
        }
        case 'Escape': return [close(state, 'arrow'), NONE];
        case 'Tab': return [close(state, null), NONE];
    }
}

/**
 * A printable letter typed in the open menu: the active item moves to the next enabled one whose label starts with
 * the letters typed so far; the host clears them after a pause with {@link clearTyped}.
 */
export function typeAhead(state: SplitButtonState, letter: string): SplitButtonState {
    if (!state.open || letter.length !== 1) return state;
    const typed = (state.typed + letter).toLowerCase();
    const n = state.items.length;
    const from = state.active ?? -1;
    // A first letter looks from the next item; more letters keep the current one when it still matches.
    const start = typed.length === 1 ? from + 1 : Math.max(from, 0);
    for (let k = 0; k < n; k++) {
        const i = (start + k) % n;
        const item = state.items[i];
        if (item !== undefined && itemEnabled(item) && item.label.toLowerCase().startsWith(typed)) {
            return { ...state, active: i, typed };
        }
    }
    return { ...state, typed };
}

/** The typed letters forgotten (the host calls it after a short pause). */
export function clearTyped(state: SplitButtonState): SplitButtonState {
    return { ...state, typed: '' };
}

function firstEnabled(items: ReadonlyArray<SplitButtonItem>): number | null {
    const i = items.findIndex(itemEnabled);
    return i < 0 ? null : i;
}

function lastEnabled(items: ReadonlyArray<SplitButtonItem>): number | null {
    for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        if (item !== undefined && itemEnabled(item)) return i;
    }
    return null;
}

function step(state: SplitButtonState, by: 1 | -1): number | null {
    const n = state.items.length;
    if (n === 0) return null;
    let i = state.active ?? (by === 1 ? -1 : n);
    for (let k = 0; k < n; k++) {
        i = (i + by + n) % n;
        const item = state.items[i];
        if (item !== undefined && itemEnabled(item)) return i;
    }
    return null;
}
