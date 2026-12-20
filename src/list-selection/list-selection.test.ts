import { describe, expect, it } from 'vitest';
import {
    UNWORDED_SELECT_ANY,
    UNWORDED_SELECT_ONE,
    offeredInRowMenu,
    selectedCountLabel,
    selectionNeedOf,
    selectionRefusal,
    shownForSelectionOnly,
} from './list-selection.js';

const SELECTED = { field: '_selected', op: 'eq', value: true };
const EDIT = { selection: 'single', selectionRefusalText: 'Select one group', showWhen: SELECTED };
const DELETE = { selection: 'multiple', bulk: { resource: '/groups/{id}' }, showWhen: SELECTED };
const RELOAD = { selection: 'none' };

describe('selectionNeedOf', () => {
    it('reads what the tree says, and a multiple without a route per row as single', () => {
        expect(selectionNeedOf(EDIT)).toBe('single');
        expect(selectionNeedOf(DELETE)).toBe('multiple');
        expect(selectionNeedOf({ selection: 'multiple' })).toBe('single');
        expect(selectionNeedOf(RELOAD)).toBe('none');
    });

    it('a node that says nothing waits for a row where its showWhen reads the selection, else it is a list action', () => {
        expect(selectionNeedOf({ showWhen: SELECTED })).toBe('single');
        expect(selectionNeedOf({ showWhen: { field: '_selectionCount', op: 'gt', value: 0 } })).toBe('single');
        expect(selectionNeedOf({})).toBe('none');
        expect(selectionNeedOf({ showWhen: { field: 'status', op: 'eq', value: 'draft' } })).toBe('none');
    });
});

describe('shownForSelectionOnly', () => {
    it('a row action whose only condition is the selection is drawn always; one with another condition keeps it', () => {
        expect(shownForSelectionOnly(EDIT)).toBe(true);
        expect(shownForSelectionOnly({ selection: 'single' })).toBe(true);
        expect(shownForSelectionOnly({ selection: 'single', showWhen: { field: 'status', op: 'eq', value: 'draft' } })).toBe(false);
        expect(shownForSelectionOnly(RELOAD)).toBe(false);
    });
});

describe('selectionRefusal', () => {
    it('one row wanted: none selected says pick one, several say pick one of them, one is fine', () => {
        expect(selectionRefusal(EDIT, 0)).toBe('Select a group');
        expect(selectionRefusal(EDIT, 2)).toBe('Select one group');
        expect(selectionRefusal(EDIT, 1)).toBeNull();
    });

    it('one or more wanted: only none selected refuses', () => {
        expect(selectionRefusal({ ...DELETE, selectionRefusalText: 'Select one group' }, 0)).toBe('Select a group');
        expect(selectionRefusal(DELETE, 0)).toBe(UNWORDED_SELECT_ANY);
        expect(selectionRefusal(DELETE, 3)).toBeNull();
    });

    it('a list action is never refused for the selection, and the kit has words where the tree has none', () => {
        expect(selectionRefusal(RELOAD, 0)).toBeNull();
        expect(selectionRefusal({ selection: 'single' }, 2)).toBe(UNWORDED_SELECT_ONE);
        expect(selectionRefusal({ selection: 'single', selectionEmptyText: 'Pick a calendar' }, 0)).toBe('Pick a calendar');
    });
});

describe('selectedCountLabel and offeredInRowMenu', () => {
    it('says how many are selected, and nothing with none', () => {
        expect(selectedCountLabel(0)).toBeNull();
        expect(selectedCountLabel(1)).toBe('1 selected');
        expect(selectedCountLabel(3)).toBe('3 selected');
    });

    it('with several rows selected a row menu offers one-or-more actions only', () => {
        expect(offeredInRowMenu(EDIT, 1)).toBe(true);
        expect(offeredInRowMenu(EDIT, 3)).toBe(false);
        expect(offeredInRowMenu(DELETE, 3)).toBe(true);
        expect(offeredInRowMenu(RELOAD, 1)).toBe(false);
    });
});
