import {
    chosenIds,
    createDualListbox,
    dragged,
    drop,
    reorder,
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

describe('a dual listbox: drag and drop', () => {
    it('carries the selection when the grabbed row is in it, else that row alone; never a fixed row', () => {
        let s = createDualListbox(ITEMS, []);
        s = pick(s, 'available', 'content');
        s = pick(s, 'available', 'mail', { toggle: true });
        expect(dragged(s, 'available', 'mail')).toEqual(['content', 'mail']);
        expect(dragged(s, 'available', 'users')).toEqual(['users']);
        expect(dragged(s, 'available', 'admin')).toEqual([]);
    });

    it('moves several rows to the other side at once, as the buttons do, both ways', () => {
        const s = createDualListbox(ITEMS, ['users']);
        const there = drop(s, 'available', ['mail', 'content'], 'chosen', null);
        expect(chosenIds(there.state)).toEqual(['users', 'content', 'mail']);
        expect(there.event).toEqual({ moved: ['content', 'mail'], to: 'chosen' });
        const back = drop(there.state, 'chosen', ['users', 'mail'], 'available', 'content');
        expect(chosenIds(back.state)).toEqual(['content']);
        expect(drop(s, 'available', ['admin'], 'chosen', null).event).toBeNull();
    });

    it('has no order of its own unless orderable: a drop line and a drop on the same side change nothing', () => {
        const s = createDualListbox(ITEMS, ['mail', 'users']);
        expect(chosenIds(drop(s, 'available', ['content'], 'chosen', 'users').state)).toEqual(['users', 'content', 'mail']);
        const same = drop(s, 'chosen', ['mail'], 'chosen', 'users');
        expect(same.event).toBeNull();
        expect(same.state).toBe(s);
    });

    describe('orderable (order means priority)', () => {
        const ordered = (): ReturnType<typeof createDualListbox> => createDualListbox(ITEMS, ['mail', 'users', 'content'], { orderable: true });

        it('keeps the order given, and the value is that order', () => {
            expect(chosenIds(ordered())).toEqual(['mail', 'users', 'content']);
            expect(ids(visible(ordered(), 'chosen'))).toEqual(['mail', 'users', 'content']);
        });

        it('places dropped rows at the line, or last; the buttons add at the end', () => {
            const s = createDualListbox(ITEMS, ['mail', 'users'], { orderable: true });
            expect(chosenIds(drop(s, 'available', ['content'], 'chosen', 'users').state)).toEqual(['mail', 'content', 'users']);
            expect(chosenIds(drop(s, 'available', ['content', 'elodie'], 'chosen', null).state)).toEqual(['mail', 'users', 'content', 'elodie']);
            expect(chosenIds(moveOne(s, 'available', 'content').state)).toEqual(['mail', 'users', 'content']);
        });

        it('reorders by drag within the chosen list, several rows at once, and says so', () => {
            const up = drop(ordered(), 'chosen', ['content'], 'chosen', 'mail');
            expect(chosenIds(up.state)).toEqual(['content', 'mail', 'users']);
            expect(up.event).toEqual({ moved: ['content'], to: 'chosen', reordered: true });
            const two = drop(ordered(), 'chosen', ['mail', 'users'], 'chosen', null);
            expect(chosenIds(two.state)).toEqual(['content', 'mail', 'users']);
        });

        it('a drop on its own place changes nothing; a line on a dragged row means after the dragged rows', () => {
            expect(drop(ordered(), 'chosen', ['users'], 'chosen', 'content').event).toBeNull();
            const s = drop(ordered(), 'chosen', ['mail', 'users'], 'chosen', 'users');
            expect(s.event).toBeNull();
            const avail = drop(ordered(), 'available', ['elodie'], 'available', null);
            expect([avail.event, chosenIds(avail.state)]).toEqual([null, ['mail', 'users', 'content']]);
        });

        it('keeps its order through a search: the line names a row, not a place in the filtered list', () => {
            const s = setSearch(ordered(), 'chosen', 'u');
            expect(ids(visible(s, 'chosen'))).toEqual(['users', 'content']);
            expect(chosenIds(drop(s, 'chosen', ['content'], 'chosen', 'users').state)).toEqual(['mail', 'content', 'users']);
        });
    });
});

describe('a dual listbox: reordering without a drag (keyboard, screen reader, one finger)', () => {
    const ordered = (): ReturnType<typeof createDualListbox> => createDualListbox(ITEMS, ['mail', 'users', 'content', 'elodie'], { orderable: true });
    const select = (s: ReturnType<typeof createDualListbox>, ...picked: string[]): ReturnType<typeof createDualListbox> =>
        picked.reduce((acc, id, i) => pick(acc, 'chosen', id, { toggle: i > 0 }), s);

    it('moves the selection one place up or down, and says it reordered', () => {
        const up = reorder(select(ordered(), 'content'), 'up');
        expect(chosenIds(up.state)).toEqual(['mail', 'content', 'users', 'elodie']);
        expect(up.event).toEqual({ moved: ['content'], to: 'chosen', reordered: true });
        expect(chosenIds(reorder(select(ordered(), 'users'), 'down').state)).toEqual(['mail', 'content', 'users', 'elodie']);
    });

    it('changes nothing at the top or the bottom, with nothing selected, or when not orderable', () => {
        expect(reorder(select(ordered(), 'mail'), 'up').event).toBeNull();
        expect(reorder(select(ordered(), 'elodie'), 'down').event).toBeNull();
        expect(reorder(ordered(), 'first').event).toBeNull();
        const plain = select(createDualListbox(ITEMS, ['mail', 'users']), 'mail');
        expect(reorder(plain, 'down')).toEqual({ state: plain, event: null });
    });

    it('moves a two-row selection together, keeping its own order, by a place or to an end', () => {
        const two = select(ordered(), 'users', 'elodie');
        expect(chosenIds(reorder(two, 'up').state)).toEqual(['users', 'mail', 'elodie', 'content']);
        expect(chosenIds(reorder(two, 'first').state)).toEqual(['users', 'elodie', 'mail', 'content']);
        expect(chosenIds(reorder(select(ordered(), 'mail', 'users'), 'last').state)).toEqual(['content', 'elodie', 'mail', 'users']);
    });

    it('never moves a fixed row, nor moves the selection past one', () => {
        const fenced = createDualListbox(ITEMS, ['mail', 'admin', 'users', 'content'], { orderable: true });
        expect(reorder(select(fenced, 'users'), 'up').event).toBeNull();
        expect(chosenIds(reorder(select(fenced, 'content'), 'first').state)).toEqual(['mail', 'admin', 'content', 'users']);
        expect(chosenIds(reorder(select(fenced, 'mail'), 'last').state)).toEqual(['mail', 'admin', 'users', 'content']);
        expect(reorder(select(fenced, 'admin'), 'down').event).toBeNull();
    });

    it('lets a drop reach no order the keys cannot: beyond a fixed row it lands at it, on either side', () => {
        const fenced = createDualListbox(ITEMS, ['mail', 'admin', 'users', 'content'], { orderable: true });
        expect(chosenIds(drop(fenced, 'chosen', ['content'], 'chosen', 'mail').state)).toEqual(['mail', 'admin', 'content', 'users']);
        expect(chosenIds(drop(fenced, 'chosen', ['mail'], 'chosen', null).state)).toEqual(['mail', 'admin', 'users', 'content']);
        expect(drop(fenced, 'chosen', ['mail'], 'chosen', 'content').event).toBeNull();
        expect(chosenIds(drop(fenced, 'chosen', ['users'], 'chosen', null).state)).toEqual(['mail', 'admin', 'content', 'users']);
    });

    it('places an arriving row after the last fixed row, where the buttons put it: a line there is kept, one above moves down to it', () => {
        const fenced = createDualListbox(ITEMS, ['mail', 'admin', 'users', 'content'], { orderable: true });
        expect(chosenIds(drop(fenced, 'available', ['elodie'], 'chosen', 'content').state)).toEqual(['mail', 'admin', 'users', 'elodie', 'content']);
        expect(chosenIds(drop(fenced, 'available', ['elodie'], 'chosen', 'mail').state)).toEqual(['mail', 'admin', 'elodie', 'users', 'content']);
        const open = createDualListbox(ITEMS, ['mail', 'users'], { orderable: true });
        expect(chosenIds(drop(open, 'available', ['elodie'], 'chosen', 'mail').state)).toEqual(['elodie', 'mail', 'users']);
    });

    it('answers Alt with the arrows, Home and End on an orderable chosen side; elsewhere leaves them to the page', () => {
        const step = key(select(ordered(), 'content'), 'chosen', { key: 'ArrowUp', alt: true });
        expect([step.handled, chosenIds(step.state)]).toEqual([true, ['mail', 'content', 'users', 'elodie']]);
        expect(chosenIds(key(select(ordered(), 'elodie'), 'chosen', { key: 'Home', alt: true }).state)[0]).toBe('elodie');
        expect(key(ordered(), 'available', { key: 'ArrowUp', alt: true }).handled).toBe(false);
        expect(key(select(createDualListbox(ITEMS, ['mail']), 'mail'), 'chosen', { key: 'ArrowDown', alt: true }).handled).toBe(false);
    });
});

