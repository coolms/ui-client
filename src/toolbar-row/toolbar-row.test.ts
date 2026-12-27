import { describe, expect, it } from 'vitest';
import { fittingEntries, stayingEntries, tabInUse } from './toolbar-row.js';

describe('one toolbar row: how many entries fit', () => {
    it('keeps every entry when all fit, the "..." button then not needed', () => {
        expect(fittingEntries({ widths: [30, 30, 30], row: 90, more: 30 })).toBe(3);
        expect(fittingEntries({ widths: [30, 30, 30], row: 100, more: 30, gap: 5 })).toBe(3);
        expect(fittingEntries({ widths: [], row: 100, more: 30 })).toBe(0);
    });

    it('keeps as many as fit beside the "..." button when one entry is too many', () => {
        // Four of 30 need 120; the row has 100: the button (30) leaves 70, so two fit.
        expect(fittingEntries({ widths: [30, 30, 30, 30], row: 100, more: 30 })).toBe(2);
        // Gaps count: 30 + 4 + 30 + 4 (before the button) + 30 = 98.
        expect(fittingEntries({ widths: [30, 30, 30, 30], row: 98, more: 30, gap: 4 })).toBe(2);
        expect(fittingEntries({ widths: [30, 30, 30, 30], row: 97, more: 30, gap: 4 })).toBe(1);
    });

    it('cuts at the end of a group rather than inside it, while a whole group can go to the menu', () => {
        const groups = ['marks', 'marks', 'lists', 'lists', 'lists'];
        // Room beside the button for three entries; the third starts the lists, so the row ends after the marks.
        expect(fittingEntries({ widths: [30, 30, 30, 30, 30], groups, row: 130, more: 30 })).toBe(2);
        // The space between groups counts where the group changes.
        expect(fittingEntries({ widths: [30, 30, 30, 30, 30], groups, row: 149, more: 30, gap: 4, groupGap: 12 })).toBe(2);
    });

    it('splits the first group only when nothing smaller fits', () => {
        const groups = ['marks', 'marks', 'marks', 'lists'];
        expect(fittingEntries({ widths: [30, 30, 30, 30], groups, row: 100, more: 30 })).toBe(2);
    });

    it('puts everything in the menu when not one entry fits beside the button', () => {
        expect(fittingEntries({ widths: [30, 30], row: 40, more: 30 })).toBe(0);
        expect(fittingEntries({ widths: [30, 30], row: 59, more: 30 })).toBe(0);
        expect(fittingEntries({ widths: [30, 30], row: 60, more: 30 })).toBe(2);
    });
});

describe('one toolbar row: which tools leave it first', () => {
    const groups = ['history', 'style', 'text', 'text', 'colour', 'list'];
    const widths = [30, 60, 30, 30, 30, 30];
    const leaves = ['colour', 'list', 'style', 'text'];
    const kept = (row: number, more = 30): string => stayingEntries({ widths, groups, leaves, row, more }).map((stays, i) => stays ? groups[i] : '-').join(' ');

    it('keeps every tool while all fit without the "..." button', () => {
        expect(kept(210)).toBe('history style text text colour list');
    });

    it('lets whole groups go in the order the tab says, from wherever they stand', () => {
        expect(kept(209)).toBe('history style text text - -');
        expect(kept(180)).toBe('history style text text - -');
        expect(kept(179)).toBe('history - text text - -');
        expect(kept(119)).toBe('history - - - - -');
    });

    it('lets a group the tab did not name go last, and splits it only when nothing smaller fits', () => {
        const marks = { widths: [30, 30, 30, 30], groups: ['marks', 'marks', 'marks', 'lists'], leaves: ['lists', 'gone'], more: 30 };
        expect(stayingEntries({ ...marks, row: 119 })).toEqual([true, true, false, false]);
        expect(stayingEntries({ ...marks, row: 100 })).toEqual([true, true, false, false]);
        expect(stayingEntries({ ...marks, row: 59 })).toEqual([false, false, false, false]);
    });

    it('counts the gaps between what stays, not between what left', () => {
        const row = { widths: [30, 30, 30], groups: ['a', 'b', 'c'], leaves: ['b'], more: 30, gap: 4, groupGap: 12 };
        expect(stayingEntries({ ...row, row: 114 })).toEqual([true, true, true]);
        expect(stayingEntries({ ...row, row: 113 }), '30, 12, 30, 12 and the button').toEqual([true, false, false]);
        expect(stayingEntries({ ...row, widths: [30, 40, 30], row: 114 })).toEqual([true, false, true]);
    });

    it('cuts from the end where the tab says no order, as fittingEntries does', () => {
        for (const row of [210, 180, 120, 70, 20]) {
            const fit = fittingEntries({ widths, groups, row, more: 30 });
            expect(stayingEntries({ widths, groups, row, more: 30 })).toEqual(widths.map((_width, i) => i < fit));
        }
    });
});

describe('the tab whose tools are shown', () => {
    const lasting = [{ name: 'home' }, { name: 'insert' }];
    const withTable = [...lasting, { name: 'table', contextual: true }];

    it('is the one chosen, and a tab that appears does not take its place', () => {
        expect(tabInUse(lasting, null, null)).toBe('home');
        expect(tabInUse(withTable, 'insert', 'insert')).toBe('insert');
        expect(tabInUse(withTable, 'table', 'insert')).toBe('table');
    });

    it('is the one before it again when the tab in use goes', () => {
        expect(tabInUse(lasting, 'table', 'insert')).toBe('insert');
        expect(tabInUse(lasting, 'table', null)).toBe('home');
        expect(tabInUse([], 'table', 'insert')).toBeNull();
    });
});
