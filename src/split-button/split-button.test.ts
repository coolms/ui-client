import { describe, expect, it } from 'vitest';
import {
    chooseItem,
    clearTyped,
    close,
    createSplitButton,
    focusMoved,
    hasMenu,
    pressKey,
    pressPrimary,
    toggleMenu,
    typeAhead,
    type SplitButtonItem,
} from './split-button.js';

const ITEMS: SplitButtonItem[] = [
    { id: 'save-close', label: 'Save and close' },
    { id: 'save-as', label: 'Save as' },
    { id: 'export', label: 'Export', disabledReason: 'Nothing to export yet.' },
    { id: 'print', label: 'Print' },
];

describe('a split button', () => {
    it('the primary works with one press, the menu closed, and is never listed in the menu', () => {
        const s = createSplitButton('save', [{ id: 'save', label: 'Save' }, ...ITEMS]);
        expect(s.items.map(i => i.id)).toEqual(['save-close', 'save-as', 'export', 'print']);
        const [after, answer] = pressPrimary(toggleMenu(s));
        expect(answer).toEqual({ kind: 'primary' });
        expect(after.open).toBe(false);
    });

    it('no further actions, no arrow, and its keys do nothing', () => {
        const s = createSplitButton('save', []);
        expect(hasMenu(s)).toBe(false);
        expect(toggleMenu(s).open).toBe(false);
        expect(pressKey(s, 'ArrowDown')[0].open).toBe(false);
    });

    it('the arrow opens on the first item, enabled or not; ArrowUp on the arrow opens on the last', () => {
        const s = createSplitButton('save', ITEMS);
        const firstDisabled = createSplitButton('save', [ITEMS[2]!, ITEMS[0]!]);
        expect(toggleMenu(firstDisabled)).toMatchObject({ open: true, active: 0 });
        expect(toggleMenu(s)).toMatchObject({ open: true, active: 0 });
        expect(pressKey(s, 'ArrowUp')[0]).toMatchObject({ open: true, active: 3 });
        expect(toggleMenu(toggleMenu(s)).open).toBe(false);
    });

    it('the arrows, Home and End move over every item, a disabled one included so its reason is reached, wrapping', () => {
        let s = toggleMenu(createSplitButton('save', ITEMS));
        s = pressKey(s, 'ArrowDown')[0];
        expect(s.active).toBe(1);
        s = pressKey(s, 'ArrowDown')[0];
        expect(s.active).toBe(2);
        s = pressKey(s, 'ArrowDown')[0];
        expect(s.active).toBe(3);
        s = pressKey(s, 'ArrowDown')[0];
        expect(s.active).toBe(0);
        s = pressKey(s, 'ArrowUp')[0];
        expect(s.active).toBe(3);
        expect(pressKey(s, 'Home')[0].active).toBe(0);
        expect(pressKey(s, 'End')[0].active).toBe(3);
    });

    it('Enter or Space chooses the active item and closes; Escape and Tab close with nothing chosen', () => {
        const open = pressKey(toggleMenu(createSplitButton('save', ITEMS)), 'ArrowDown')[0];
        const [after, answer] = pressKey(open, 'Enter');
        expect(answer).toEqual({ kind: 'item', id: 'save-as' });
        expect(after.open).toBe(false);
        expect(pressKey(open, ' ')[1]).toEqual({ kind: 'item', id: 'save-as' });
        expect(pressKey(open, 'Escape')).toEqual([close(open), { kind: 'none' }]);
        expect(pressKey(open, 'Tab')[0].open).toBe(false);
    });

    it('a disabled item answers its reason, by a press or by the keys, and the menu stays open on it', () => {
        const open = toggleMenu(createSplitButton('save', ITEMS));
        const refused = { kind: 'refused', reason: 'Nothing to export yet.' };
        const [pressed, byPress] = chooseItem(open, 'export');
        expect(byPress).toEqual(refused);
        expect(pressed).toMatchObject({ open: true, active: 2 });
        const onExport = pressKey(pressKey(open, 'ArrowDown')[0], 'ArrowDown')[0];
        for (const key of ['Enter', ' '] as const) {
            const [after, answer] = pressKey(onExport, key);
            expect(answer).toEqual(refused);
            expect(after).toMatchObject({ open: true, active: 2 });
        }
        expect(chooseItem(open, 'print')[1]).toEqual({ kind: 'item', id: 'print' });
    });

    it('type-ahead moves to the next item starting with the letters typed, a disabled one included', () => {
        let s = toggleMenu(createSplitButton('save', ITEMS));
        s = typeAhead(s, 's');
        expect(s.active).toBe(1);
        s = typeAhead(clearTyped(s), 's');
        expect(s.active).toBe(0);
        s = typeAhead(clearTyped(s), 'e');
        expect(s.active).toBe(2);
        s = typeAhead(clearTyped(s), 's');
        expect(s.active).toBe(0);
        s = typeAhead(typeAhead(clearTyped(s), 's'), 'a');
        expect(s.active).toBe(1);
        expect(typeAhead(s, 'v').active).toBe(1);
    });

    it('focus goes back to the arrow after Escape or a press outside, to the primary after choosing, nowhere after Tab', () => {
        const open = toggleMenu(createSplitButton('save', ITEMS));
        expect(pressKey(open, 'Escape')[0].focus).toBe('arrow');
        expect(close(open).focus).toBe('arrow');
        expect(chooseItem(open, 'print')[0].focus).toBe('primary');
        expect(pressKey(open, 'Tab')[0].focus).toBeNull();
        expect(focusMoved(close(open)).focus).toBeNull();
        expect(close(createSplitButton('save', ITEMS)).focus).toBeNull();
    });

    it('a refused primary is still one press, answering its reason instead of the action', () => {
        const s = createSplitButton('save', ITEMS, 'Nothing has changed.');
        expect(pressPrimary(s)[1]).toEqual({ kind: 'refused', reason: 'Nothing has changed.' });
        expect(pressPrimary(createSplitButton('save', ITEMS, ''))[1]).toEqual({ kind: 'primary' });
    });
});
