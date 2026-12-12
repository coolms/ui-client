import {
    chosenIds,
    createDualListbox,
    key,
    moveAll,
    moveOne,
    moveSelected,
    pick,
    selectAll,
    setSearch,
    sideOf,
    visible,
    type ListboxItem,
} from './dual-listbox.js';

const ITEMS: ListboxItem[] = [
    { id: 'users', label: 'Users', description: 'Signs in to Workspace.' },
    { id: 'content', label: 'Content', description: 'Writes and publishes pages.' },
    { id: 'mail', label: 'Mail', description: 'Reads and sends the shared mailboxes.' },
    { id: 'elodie', label: 'Élodie’s team', description: null },
    { id: 'admin', label: 'Administrators', description: 'Runs the installation.', fixed: true },
];
const ids = (items: ListboxItem[]): string[] => items.map((i) => i.id);

describe('a dual listbox: what each side shows', () => {
    it('leaves out a chosen id that names no item, and keeps the chosen in the items\' order', () => {
        const s = createDualListbox(ITEMS, ['mail', 'nobody', 'users']);

        expect(chosenIds(s)).toEqual(['users', 'mail']);
        expect(ids(visible(s, 'chosen'))).toEqual(['users', 'mail']);
        expect(ids(visible(s, 'available'))).toEqual(['content', 'elodie', 'admin']);
    });

    it('finds an item by every word of its search, in its label or its description, accents and case aside', () => {
        const s = createDualListbox(ITEMS, []);

        expect(ids(visible(setSearch(s, 'available', 'ELODIE'), 'available'))).toEqual(['elodie']);
        expect(ids(visible(setSearch(s, 'available', 'shared mail'), 'available'))).toEqual(['mail']);
        expect(ids(visible(setSearch(s, 'available', 'pages users'), 'available'))).toEqual([]);
    });

    it('keeps each side\'s search its own', () => {
        const s = setSearch(createDualListbox(ITEMS, ['users', 'mail']), 'available', 'content');

        expect(ids(visible(s, 'available'))).toEqual(['content']);
        expect(ids(visible(s, 'chosen'))).toEqual(['users', 'mail']);
    });
});

describe('a dual listbox: selecting', () => {
    const s0 = createDualListbox(ITEMS, []);

    it('a click selects that item alone; with toggle it is added or taken away', () => {
        let s = pick(s0, 'available', 'users');
        expect([...sideOf(s, 'available').selected]).toEqual(['users']);
        s = pick(s, 'available', 'mail', { toggle: true });
        expect([...sideOf(s, 'available').selected].sort()).toEqual(['mail', 'users']);
        s = pick(s, 'available', 'users', { toggle: true });
        expect([...sideOf(s, 'available').selected]).toEqual(['mail']);
    });

    it('a range runs from the anchor to the item, over what the side shows, the fixed left out', () => {
        const s = pick(pick(s0, 'available', 'content'), 'available', 'admin', { range: true });

        expect([...sideOf(s, 'available').selected].sort()).toEqual(['content', 'elodie', 'mail']);
    });

    it('selects every item shown, the fixed left out; a fixed item is never selected by a click', () => {
        expect([...sideOf(selectAll(s0, 'available'), 'available').selected].sort()).toEqual(['content', 'elodie', 'mail', 'users']);
        expect(sideOf(pick(s0, 'available', 'admin'), 'available').selected.size).toBe(0);
    });

    it('a new search keeps only the selected items still shown', () => {
        const s = setSearch(selectAll(s0, 'available'), 'available', 'mail');

        expect([...sideOf(s, 'available').selected]).toEqual(['mail']);
        expect(sideOf(s, 'available').active).toBe('mail');
    });
});

describe('a dual listbox: moving', () => {
    it('moves the selection to the other side, where it arrives selected, and says what moved in order', () => {
        const s0 = pick(pick(createDualListbox(ITEMS, []), 'available', 'mail'), 'available', 'users', { toggle: true });
        const { state, event } = moveSelected(s0, 'available');

        expect(event).toEqual({ moved: ['users', 'mail'], to: 'chosen' });
        expect(chosenIds(state)).toEqual(['users', 'mail']);
        expect([...sideOf(state, 'chosen').selected].sort()).toEqual(['mail', 'users']);
        expect(sideOf(state, 'available').selected.size).toBe(0);

        const back = moveSelected(state, 'chosen');
        expect(back.event).toEqual({ moved: ['users', 'mail'], to: 'available' });
        expect(chosenIds(back.state)).toEqual([]);
    });

    it('says nothing when nothing is selected', () => {
        const s = createDualListbox(ITEMS, []);

        expect(moveSelected(s, 'available')).toEqual({ state: s, event: null });
    });

    it('moves all that the side shows: the search holds, the fixed stay', () => {
        const s = createDualListbox(ITEMS, []);

        expect(chosenIds(moveAll(s, 'available').state)).toEqual(['users', 'content', 'mail', 'elodie']);
        expect(chosenIds(moveAll(setSearch(s, 'available', 'mail'), 'available').state)).toEqual(['mail']);
    });

    it('moves one item on a double-click, never a fixed one', () => {
        const s = createDualListbox(ITEMS, ['admin']);

        expect(moveOne(s, 'available', 'content').event).toEqual({ moved: ['content'], to: 'chosen' });
        expect(moveOne(s, 'chosen', 'admin')).toEqual({ state: s, event: null });
    });
});

describe('a dual listbox: the keyboard', () => {
    const s0 = createDualListbox(ITEMS, ['users']);

    it('arrows move the keyboard place; with Shift the selection grows with it; Home and End go to the ends', () => {
        let s = key(s0, 'available', { key: 'ArrowDown' }).state;
        expect(sideOf(s, 'available').active).toBe('content');
        s = key(s, 'available', { key: 'ArrowDown', shift: true }).state;
        expect([...sideOf(s, 'available').selected].sort()).toEqual(['content', 'mail']);
        s = key(s, 'available', { key: 'End' }).state;
        expect(sideOf(s, 'available').active).toBe('admin');
        s = key(s, 'available', { key: 'Home' }).state;
        expect(sideOf(s, 'available').active).toBe('content');
    });

    it('Space selects the item under the keyboard; Enter moves the selection, or that item when none', () => {
        let s = key(s0, 'available', { key: 'ArrowDown' }).state;
        s = key(s, 'available', { key: ' ' }).state;
        expect([...sideOf(s, 'available').selected]).toEqual(['content']);
        const moved = key(s, 'available', { key: 'Enter' });
        expect(moved.event).toEqual({ moved: ['content'], to: 'chosen' });

        const one = key(key(s0, 'available', { key: 'ArrowDown' }).state, 'available', { key: 'Enter' });
        expect(one.event).toEqual({ moved: ['content'], to: 'chosen' });
    });

    it('Delete or Backspace on the chosen side moves back; on the available side they are the page\'s', () => {
        const chosen = key(s0, 'chosen', { key: 'ArrowDown' }).state;

        expect(key(chosen, 'chosen', { key: 'Delete' }).event).toEqual({ moved: ['users'], to: 'available' });
        expect(key(s0, 'available', { key: 'Backspace' }).handled).toBe(false);
    });

    it('Ctrl+A selects every item shown; other keys are left to the page', () => {
        expect([...sideOf(key(s0, 'available', { key: 'a', mod: true }).state, 'available').selected].sort())
            .toEqual(['content', 'elodie', 'mail']);
        expect(key(s0, 'available', { key: 'a' }).handled).toBe(false);
        expect(key(s0, 'available', { key: 'Tab' }).handled).toBe(false);
    });
});
