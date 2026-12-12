/**
 * Tabs, without a framework: which tab is shown, which one the keyboard is on, and the keys that move between them, as
 * the tabs pattern has them. A wrapper draws the tab list and the panels; the panels' one shared height is the
 * wrapper's drawing, not state.
 */

export interface Tab {
    readonly id: string;
    readonly label: string;
    /** Shown, but never chosen: the keyboard passes over it. */
    readonly disabled?: boolean;
}

export interface TabsState {
    readonly tabs: readonly Tab[];
    /** The tab whose panel is shown. */
    readonly selected: string | null;
    /** The tab the keyboard is on; it moves without choosing until Enter or Space, unless choosing follows focus. */
    readonly focused: string | null;
    /** Whether moving the keyboard also shows the tab (the pattern's automatic activation). */
    readonly followFocus: boolean;
}

/** The state for these tabs: the given tab shown, or the first that is not disabled. */
export function createTabs(tabs: readonly Tab[], selected?: string | null, options: { followFocus?: boolean } = {}): TabsState {
    const enabled = tabs.filter((t) => t.disabled !== true);
    const start = enabled.find((t) => t.id === selected)?.id ?? enabled[0]?.id ?? null;
    return { tabs, selected: start, focused: start, followFocus: options.followFocus ?? false };
}

/** A click on a tab: it is shown, and the keyboard is on it; a disabled tab is not. */
export function selectTab(state: TabsState, id: string): TabsState {
    const tab = state.tabs.find((t) => t.id === id);
    if (tab === undefined || tab.disabled === true) return state;
    return { ...state, selected: id, focused: id };
}

/** New tabs (one added or taken away): the shown tab kept if it is still there and enabled, else the first that is. */
export function setTabs(state: TabsState, tabs: readonly Tab[]): TabsState {
    const next = createTabs(tabs, state.selected, { followFocus: state.followFocus });
    const focusedStill = tabs.some((t) => t.id === state.focused && t.disabled !== true);
    return focusedStill ? { ...next, focused: state.focused } : next;
}

export type TabsOrientation = 'horizontal' | 'vertical';

/**
 * A key on the tab list; `handled` false leaves it to the page.
 *   ArrowRight, ArrowLeft (horizontal) or ArrowDown, ArrowUp (vertical)   the next or previous enabled tab, round the ends
 *   Home, End                                                             the first or the last enabled tab
 *   Enter, Space                                                          the tab under the keyboard shown
 * With followFocus, every move shows the tab it lands on.
 */
export function tabKey(state: TabsState, key: string, orientation: TabsOrientation = 'horizontal'): { readonly state: TabsState; readonly handled: boolean } {
    const enabled = state.tabs.filter((t) => t.disabled !== true);
    if (enabled.length === 0) return { state, handled: false };
    const at = enabled.findIndex((t) => t.id === state.focused);
    const [prev, next] = orientation === 'horizontal' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const land = (index: number): TabsState => {
        const id = enabled[(index + enabled.length) % enabled.length].id;
        return state.followFocus ? { ...state, focused: id, selected: id } : { ...state, focused: id };
    };
    switch (key) {
        case next: return { state: land(at < 0 ? 0 : at + 1), handled: true };
        case prev: return { state: land(at < 0 ? 0 : at - 1), handled: true };
        case 'Home': return { state: land(0), handled: true };
        case 'End': return { state: land(enabled.length - 1), handled: true };
        case 'Enter':
        case ' ':
            return state.focused === null ? { state, handled: true } : { state: selectTab(state, state.focused), handled: true };
        default: return { state, handled: false };
    }
}

/** The ids that tie a tab to its panel (aria-controls, aria-labelledby), under a prefix unique on the page. */
export function tabIds(prefix: string, id: string): { readonly tab: string; readonly panel: string } {
    const safe = id.replace(/[^A-Za-z0-9_-]/g, '_');
    return { tab: `${prefix}-tab-${safe}`, panel: `${prefix}-panel-${safe}` };
}
