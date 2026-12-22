import { describe, expect, it } from 'vitest';
import { fittingEntries } from './toolbar-row.js';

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
