import { createTabs, selectTab, setTabs, tabIds, tabKey, type Tab } from './tabs.js';

const TABS: Tab[] = [
    { id: 'profile', label: 'Profile' },
    { id: 'groups', label: 'Groups' },
    { id: 'calendar', label: 'Calendar', disabled: true },
    { id: 'deletion', label: 'Deletion' },
];

describe('tabs: which is shown', () => {
    it('shows the tab asked for, or the first enabled one; never a disabled one', () => {
        expect(createTabs(TABS, 'groups').selected).toBe('groups');
        expect(createTabs(TABS).selected).toBe('profile');
        expect(createTabs(TABS, 'calendar').selected).toBe('profile');
        expect(createTabs([{ id: 'x', label: 'X', disabled: true }]).selected).toBeNull();
    });

    it('a click shows the tab and puts the keyboard on it; a disabled tab is not chosen', () => {
        const s = selectTab(createTabs(TABS), 'deletion');
        expect([s.selected, s.focused]).toEqual(['deletion', 'deletion']);
        expect(selectTab(s, 'calendar')).toBe(s);
    });

    it('keeps the shown tab when the tabs change, unless it went', () => {
        const s = selectTab(createTabs(TABS), 'groups');
        expect(setTabs(s, [...TABS, { id: 'extra', label: 'Extra' }]).selected).toBe('groups');
        expect(setTabs(s, TABS.filter((t) => t.id !== 'groups')).selected).toBe('profile');
    });
});

describe('tabs: the keyboard', () => {
    it('arrows move the keyboard round the ends, past a disabled tab, without choosing', () => {
        let s = createTabs(TABS);
        s = tabKey(s, 'ArrowRight').state;
        expect([s.focused, s.selected]).toEqual(['groups', 'profile']);
        s = tabKey(s, 'ArrowRight').state;
        expect(s.focused).toBe('deletion');
        s = tabKey(s, 'ArrowRight').state;
        expect(s.focused).toBe('profile');
        s = tabKey(s, 'ArrowLeft').state;
        expect(s.focused).toBe('deletion');
    });

    it('Enter or Space shows the tab under the keyboard; Home and End go to the ends', () => {
        let s = tabKey(createTabs(TABS), 'End').state;
        expect(s.focused).toBe('deletion');
        s = tabKey(s, 'Enter').state;
        expect(s.selected).toBe('deletion');
        s = tabKey(tabKey(s, 'Home').state, ' ').state;
        expect(s.selected).toBe('profile');
    });

    it('with followFocus, every move shows the tab; vertical lists use Up and Down', () => {
        const s = tabKey(createTabs(TABS, null, { followFocus: true }), 'ArrowDown', 'vertical').state;
        expect([s.focused, s.selected]).toEqual(['groups', 'groups']);
        expect(tabKey(createTabs(TABS), 'ArrowDown').handled).toBe(false);
        expect(tabKey(createTabs(TABS), 'Tab').handled).toBe(false);
    });
});

describe('tabs: ids for the tab and its panel', () => {
    it('ties a tab to its panel under a prefix, any id made safe', () => {
        expect(tabIds('ued', 'groups')).toEqual({ tab: 'ued-tab-groups', panel: 'ued-panel-groups' });
        expect(tabIds('ued', 'a b/c')).toEqual({ tab: 'ued-tab-a_b_c', panel: 'ued-panel-a_b_c' });
    });
});
