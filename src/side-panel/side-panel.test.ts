import { describe, expect, it } from 'vitest';
import {
    clampPanelWidth,
    entryByKey,
    findEntries,
    groupEntries,
    readSidePanel,
    SIDE_PANEL_ICONS_WIDTH,
    SIDE_PANEL_LEAVES,
    SIDE_PANEL_MODES,
    SIDE_PANEL_RANGE,
    shownMode,
    shownWidth,
    standsBeside,
    widthByKey,
} from './side-panel.js';

const { min, max, start } = SIDE_PANEL_RANGE;
const ROOMY = 1440;

describe('the side panel: how it opens and what is kept', () => {
    it('opens closed, in the mode the editor starts it in, when nothing was kept', () => {
        for (const kept of [null, undefined, 'tiles', 7, {}]) {
            expect(readSidePanel(kept, 'list')).toEqual({ open: false, mode: 'list', width: start });
        }
    });

    it('opens as the person left it', () => {
        for (const mode of SIDE_PANEL_MODES) {
            expect(readSidePanel({ open: true, mode, width: 333 }, 'tiles')).toEqual({ open: true, mode, width: 333 });
        }
    });

    it('takes what it knows of what was kept, and starts afresh with the rest', () => {
        expect(readSidePanel({ open: true, mode: 'carousel', width: 300 }, 'tiles')).toEqual({ open: true, mode: 'tiles', width: 300 });
        expect(readSidePanel({ open: 'yes', mode: 'icons', width: '300' }, 'tiles')).toEqual({ open: false, mode: 'icons', width: start });
        expect(readSidePanel({ open: true, mode: 'list', width: 9000 }, 'tiles').width).toBe(max);
        expect(readSidePanel({ open: true, mode: 'list', width: Number.NaN }, 'tiles').width).toBe(start);
    });
});

describe('the side panel: its width', () => {
    it('stays within its range, in whole pixels', () => {
        expect(clampPanelWidth(1)).toBe(min);
        expect(clampPanelWidth(5000)).toBe(max);
        expect(clampPanelWidth(300.4)).toBe(300);
        expect(clampPanelWidth(Number.NaN)).toBe(start);
        expect(clampPanelWidth(700, { min: 280, max: 720, start: 400 })).toBe(700);
    });

    it('is moved by the keys of its edge: the arrow that points away from the panel widens it', () => {
        expect(widthByKey('ArrowLeft', 300, 'right')).toBe(316);
        expect(widthByKey('ArrowRight', 300, 'right')).toBe(284);
        expect(widthByKey('ArrowRight', 300, 'left')).toBe(316);
        expect(widthByKey('ArrowLeft', 300, 'left')).toBe(284);
        expect(widthByKey('ArrowRight', min, 'right')).toBe(min);
        expect(widthByKey('Home', 300, 'right')).toBe(min);
        expect(widthByKey('End', 300, 'right')).toBe(max);
        expect(widthByKey('Enter', 300, 'right')).toBe(start);
        expect(widthByKey('a', 300, 'right')).toBeNull();
    });

    it('gives way to the page, and comes back when there is room again', () => {
        const state = { open: true, mode: 'tiles', width: 400 } as const;
        expect(shownWidth(state, ROOMY)).toBe(400);
        expect(shownWidth(state, SIDE_PANEL_LEAVES + 300)).toBe(300);
        expect(shownWidth(state, SIDE_PANEL_LEAVES + min)).toBe(min);
        expect(shownWidth({ ...state, mode: 'icons' }, ROOMY)).toBe(SIDE_PANEL_ICONS_WIDTH);
        expect(shownWidth({ ...state, mode: 'icons' }, ROOMY, { min, max, start, icons: 88 })).toBe(88);
        expect(state.width).toBe(400);
    });

    it('is a sheet from below, and a list, where the page would have too little left', () => {
        expect(standsBeside(ROOMY)).toBe(true);
        expect(standsBeside(SIDE_PANEL_LEAVES + min)).toBe(true);
        expect(standsBeside(SIDE_PANEL_LEAVES + min - 1)).toBe(false);
        expect(standsBeside(390)).toBe(false);
        const state = { open: true, mode: 'icons', width: start } as const;
        expect(shownMode(state, true)).toBe('icons');
        expect(shownMode(state, false)).toBe('list');
    });
});

describe('the side panel: finding an entry', () => {
    const functions = [
        { id: 'IF', name: 'IF', says: 'One value when the condition holds, another when it does not.', group: 'Logic' },
        { id: 'SUMIF', name: 'SUMIF', says: 'Adds the cells that meet a condition.', group: 'Numbers' },
        { id: 'SUM', name: 'SUM', says: 'Adds the numbers.', group: 'Numbers' },
        { id: 'DSUM', name: 'DSUM', says: 'Adds a column of a list.', group: 'Lists' },
        { id: 'SUBTOTAL', name: 'SUBTOTAL', says: 'A sum, a count or a mean of the rows that show.', group: 'Numbers' },
    ];
    const found = (search: string): string[] => findEntries(functions, search).map((entry) => entry.id);

    it('puts the name itself first, then what begins with it, what holds it, and what says it', () => {
        expect(found('sum')).toEqual(['SUM', 'SUMIF', 'DSUM', 'SUBTOTAL']);
        expect(found('condition')).toEqual(['IF', 'SUMIF']);
        expect(found('adds list')).toEqual(['DSUM']);
        expect(found('nothing of the kind')).toEqual([]);
    });

    it('answers an empty search with everything, in the order it came', () => {
        expect(findEntries(functions, '')).toBe(functions);
        expect(findEntries(functions, '   ')).toBe(functions);
    });

    it('does not mind case and accents', () => {
        const styles = [{ id: 'a', name: 'Überschrift 1' }, { id: 'b', name: 'Заголовок 1' }, { id: 'c', name: 'Citation élégante' }];
        expect(findEntries(styles, 'uber').map((entry) => entry.id)).toEqual(['a']);
        expect(findEntries(styles, 'ЗАГОЛОВОК').map((entry) => entry.id)).toEqual(['b']);
        expect(findEntries(styles, 'elegante').map((entry) => entry.id)).toEqual(['c']);
    });

    it('stands them under their headings, each heading once', () => {
        expect(groupEntries(functions).map(({ group, entries }) => [group, entries.map((entry) => entry.id)])).toEqual([
            ['Logic', ['IF']], ['Numbers', ['SUMIF', 'SUM', 'SUBTOTAL']], ['Lists', ['DSUM']],
        ]);
        expect(groupEntries([{ id: 'x', name: 'X' }])).toEqual([{ group: null, entries: [{ id: 'x', name: 'X' }] }]);
        expect(groupEntries([])).toEqual([]);
    });
});

describe('the side panel: walking it with the keys', () => {
    const list = [0, 40, 80, 120, 160];
    // Seven tiles, three in a row; then a heading, and two more under it.
    const tiles = [0, 0, 0, 90, 90, 90, 180, 300, 300];

    it('moves by one in a list, where left and right are not its keys', () => {
        expect(entryByKey('ArrowDown', 0, list)).toBe(1);
        expect(entryByKey('ArrowUp', 1, list)).toBe(0);
        expect(entryByKey('ArrowRight', 0, list)).toBeNull();
        expect(entryByKey('ArrowLeft', 1, list)).toBeNull();
        expect(entryByKey('Home', 3, list)).toBe(0);
        expect(entryByKey('End', 0, list)).toBe(4);
        expect(entryByKey('Tab', 0, list)).toBeNull();
    });

    it('moves by a row among tiles, and by one within it', () => {
        expect(entryByKey('ArrowDown', 1, tiles)).toBe(4);
        expect(entryByKey('ArrowUp', 4, tiles)).toBe(1);
        expect(entryByKey('ArrowRight', 2, tiles)).toBe(3);
        expect(entryByKey('ArrowLeft', 3, tiles)).toBe(2);
    });

    it('goes on to a shorter row, and past a heading', () => {
        expect(entryByKey('ArrowDown', 5, tiles)).toBe(6);
        expect(entryByKey('ArrowDown', 6, tiles)).toBe(7);
        expect(entryByKey('ArrowUp', 8, tiles)).toBe(6);
    });

    it('stops at both ends', () => {
        expect(entryByKey('ArrowDown', 4, list)).toBe(4);
        expect(entryByKey('ArrowUp', 0, list)).toBe(0);
        expect(entryByKey('ArrowDown', 8, tiles)).toBe(8);
        expect(entryByKey('ArrowUp', 2, tiles)).toBe(2);
        expect(entryByKey('ArrowRight', 8, tiles)).toBe(8);
        expect(entryByKey('ArrowLeft', 0, tiles)).toBe(0);
        expect(entryByKey('ArrowDown', 0, [])).toBeNull();
    });

    it('begins at the first entry when none is chosen, or when a search took the chosen one away', () => {
        for (const [tops, right] of [[list, null], [tiles, 0]] as const) {
            for (const at of [-1, tops.length, 99]) {
                expect(entryByKey('ArrowDown', at, tops)).toBe(0);
                expect(entryByKey('ArrowRight', at, tops)).toBe(right);
                expect(entryByKey('Home', at, tops)).toBe(0);
                expect(entryByKey('End', at, tops)).toBe(tops.length - 1);
                expect(entryByKey('ArrowUp', at, tops)).toBeNull();
                expect(entryByKey('ArrowLeft', at, tops)).toBeNull();
                expect(entryByKey('Tab', at, tops)).toBeNull();
            }
        }
        expect(entryByKey('End', -1, [])).toBeNull();
    });
});
