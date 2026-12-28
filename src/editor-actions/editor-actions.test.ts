import { describe, expect, it } from 'vitest';
import { actionNow, actionOf, declareActions, keysShown, menuOf, runAction, type EditorAction } from './editor-actions.js';

/** What the actions of these tests act on: some rows of a sheet, which may be read only. */
interface Rows {
    readonly from: number;
    readonly to: number;
    readonly readOnly: boolean;
    readonly bold: boolean;
    readonly done: string[];
}

const rows = (more: Partial<Rows> = {}): Rows => ({ from: 3, to: 5, readOnly: false, bold: false, done: [], ...more });
const LIST: readonly EditorAction<Rows>[] = [
    { id: 'copy', label: 'Copy', icon: 'copy', keys: 'Mod+C', command: on => { on.done.push('copy'); } },
    { id: 'paste', label: 'Paste', icon: 'clipboard', keys: 'Mod+V', can: on => !on.readOnly, command: on => { on.done.push('paste'); } },
    { id: 'bold', label: 'Bold', icon: 'type-bold', keys: 'Mod+B', isOn: on => on.bold, command: on => { on.done.push('bold'); } },
    {
        id: 'delete-rows', label: on => (on.to > on.from ? `Delete rows ${on.from} to ${on.to}` : `Delete row ${on.from}`), icon: 'trash',
        can: on => (on.readOnly ? 'This file is read only.' : true), command: on => { on.done.push('delete'); },
    },
];
const ACTIONS = declareActions(LIST);

describe('the actions of an editor', () => {
    it('are declared once: a second one of the same id is refused', () => {
        expect(() => declareActions([...LIST, { ...LIST[0]!, keys: 'Mod+X' }])).toThrow('The action "copy" is declared twice.');
    });

    it('do not share their keys, however these are written', () => {
        const more = (keys: string): EditorAction<Rows> => ({ id: 'more', label: 'More', icon: 'plus', keys, command: () => undefined });
        expect(() => declareActions([...LIST, more('mod+c')])).toThrow('"copy" and "more" have the same keys, mod+c.');
        expect(() => declareActions([more('Mod+Shift+V'), { ...more('Shift+Mod+V'), id: 'other' }])).toThrow('have the same keys');
        expect(declareActions([...LIST, more('Mod+Shift+C')]).size).toBe(LIST.length + 1);
    });

    it('do not share them under another name either: Mod is Ctrl here and Cmd on a Mac', () => {
        const more = (keys: string, id = 'more'): EditorAction<Rows> => ({ id, label: 'More', icon: 'plus', keys, command: () => undefined });
        expect(() => declareActions([...LIST, more('Ctrl+C')])).toThrow('"copy" and "more" have the same keys, Ctrl+C.');
        expect(() => declareActions([...LIST, more('Cmd+C')])).toThrow('"copy" and "more" have the same keys, Cmd+C.');
        expect(declareActions([more('Ctrl+K'), more('Cmd+K', 'other')]).size).toBe(2);
    });

    it('say an id nobody declared', () => {
        expect(() => actionOf(ACTIONS, 'print')).toThrow('No action "print" is declared.');
    });
});

describe('an action as it stands now', () => {
    it('has its name, its picture and its keys', () => {
        expect(actionNow(actionOf(ACTIONS, 'copy'), rows())).toEqual({ id: 'copy', label: 'Copy', icon: 'copy', shortcut: 'Ctrl+C', disabled: false });
    });

    it('takes its words from what is selected', () => {
        const remove = actionOf(ACTIONS, 'delete-rows');
        expect(actionNow(remove, rows()).label).toBe('Delete rows 3 to 5');
        expect(actionNow(remove, rows({ to: 3 })).label).toBe('Delete row 3');
        expect(actionNow(remove, rows()).disabled).toBe(false);
    });

    it('is marked when it deletes something stored, and a deleted row, which the undo brings back, is not', () => {
        const version: EditorAction<Rows> = { id: 'delete-version', label: 'Delete version', icon: 'trash', danger: true, command: () => undefined };
        expect(actionNow(version, rows()).danger).toBe(true);
        expect(actionNow(actionOf(ACTIONS, 'delete-rows'), rows())).not.toHaveProperty('danger');
    });

    it('takes its picture and its hint from what is selected too', () => {
        const filter: EditorAction<Rows> = {
            id: 'filter', label: 'Filter', icon: on => (on.bold ? 'funnel-fill' : 'funnel'), hint: on => `Filter rows ${on.from} to ${on.to}`, command: () => undefined,
        };
        expect(actionNow(filter, rows())).toMatchObject({ label: 'Filter', icon: 'funnel', hint: 'Filter rows 3 to 5' });
        expect(actionNow(filter, rows({ bold: true })).icon).toBe('funnel-fill');
        expect(actionNow({ ...filter, hint: 'Hides rows' }, rows()).hint).toBe('Hides rows');
        expect(actionNow(actionOf(ACTIONS, 'copy'), rows())).not.toHaveProperty('hint');
    });

    it('is disabled when it cannot be done, and says why when the action does', () => {
        expect(actionNow(actionOf(ACTIONS, 'paste'), rows({ readOnly: true }))).toEqual({
            id: 'paste', label: 'Paste', icon: 'clipboard', shortcut: 'Ctrl+V', disabled: true,
        });
        expect(actionNow(actionOf(ACTIONS, 'delete-rows'), rows({ readOnly: true }))).toMatchObject({ disabled: true, refusal: 'This file is read only.' });
    });

    it('is on or off only when it is a switch', () => {
        expect(actionNow(actionOf(ACTIONS, 'bold'), rows({ bold: true })).on).toBe(true);
        expect(actionNow(actionOf(ACTIONS, 'bold'), rows()).on).toBe(false);
        expect(actionNow(actionOf(ACTIONS, 'copy'), rows())).not.toHaveProperty('on');
    });
});

describe('the entries of a menu', () => {
    it('stand in their groups, a line between two of them and none for an empty group', () => {
        const said = menuOf(ACTIONS, [[], ['copy', 'paste'], [], ['delete-rows']], rows()).map(one => ('divider' in one ? '-' : one.label));
        expect(said).toEqual(['Copy', 'Paste', '-', 'Delete rows 3 to 5']);
    });

    it('have ids of their own, the lines too', () => {
        const ids = menuOf(ACTIONS, [['copy'], ['paste'], ['bold']], rows()).map(one => one.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('keep their place when they cannot be done', () => {
        const ids = (on: Rows): string[] => menuOf(ACTIONS, [['copy', 'paste'], ['delete-rows']], on).map(one => one.id);
        expect(ids(rows({ readOnly: true }))).toEqual(ids(rows()));
    });

    it('are what a tool says of the same action', () => {
        const [entry] = menuOf(ACTIONS, [['bold']], rows({ bold: true }), true);
        expect(entry).toEqual(actionNow(actionOf(ACTIONS, 'bold'), rows({ bold: true }), true));
    });
});

describe('an action that asks which one', () => {
    interface Cells { readonly format: string; readonly offered: readonly string[]; readonly done: (string | undefined)[] }
    const cells = (more: Partial<Cells> = {}): Cells => ({ format: '0.00', offered: ['', '0.00', '#,##0:00'], done: [], ...more });
    const FORMATS = declareActions<Cells>([
        { id: 'format', label: 'Number format', icon: '123', choices: on => on.offered.map(id => ({ id, label: id || 'General', on: id === on.format })), command: (on, choice) => { on.done.push(choice); } },
        { id: 'clear', label: 'Clear', icon: 'eraser', command: (on, choice) => { on.done.push(choice); } },
    ]);

    it('names its choices, the one in force marked', () => {
        expect(menuOf(FORMATS, [['format']], cells())).toEqual([{
            id: 'format', label: 'Number format', icon: '123', disabled: false, children: [
                { id: 'format:', choice: '', label: 'General', on: false, disabled: false },
                { id: 'format:0.00', choice: '0.00', label: '0.00', on: true, disabled: false },
                { id: 'format:#,##0:00', choice: '#,##0:00', label: '#,##0:00', on: false, disabled: false },
            ],
        }]);
        expect(actionNow(actionOf(FORMATS, 'clear'), cells())).not.toHaveProperty('children');
    });

    it('cannot be done with nothing to choose from', () => {
        const said = actionNow(actionOf(FORMATS, 'format'), cells({ offered: [] }));
        expect(said.disabled).toBe(true);
        expect(said).not.toHaveProperty('children');
    });

    it('is done with the one chosen, also an empty one and one with the sign between in it', () => {
        const on = cells();
        expect(['format:', 'format:#,##0:00', 'clear'].map(id => runAction(FORMATS, id, on))).toEqual([true, true, true]);
        expect(on.done).toEqual(['', '#,##0:00', undefined]);
    });

    it('is not done without a choice, with one that is not offered, nor is another action with any', () => {
        const on = cells();
        expect(['format', 'format:0%', 'clear:0.00'].map(id => runAction(FORMATS, id, on))).toEqual([false, false, false]);
        expect(on.done).toEqual([]);
    });

    it('is told from its choices by its id, so none may have the sign between', () => {
        expect(() => declareActions([{ id: 'a:b', label: 'A', icon: 'a', command: () => undefined }])).toThrow('The action "a:b" has ":" in its id.');
    });
});

describe('doing it', () => {
    it('runs the action on what it was asked for', () => {
        const on = rows();
        expect(runAction(ACTIONS, 'paste', on)).toBe(true);
        expect(on.done).toEqual(['paste']);
    });

    it('does nothing when it cannot be done any more', () => {
        const on = rows({ readOnly: true });
        expect(runAction(ACTIONS, 'paste', on)).toBe(false);
        expect(runAction(ACTIONS, 'delete-rows', on)).toBe(false);
        expect(on.done).toEqual([]);
    });
});

describe('the keys', () => {
    it('are named as the keyboard of the person has them', () => {
        expect(keysShown('Mod+Shift+V')).toBe('Ctrl+Shift+V');
        expect(keysShown('Mod+Shift+V', true)).toBe('Cmd+Shift+V');
        expect(keysShown('Del', true)).toBe('Del');
    });
});
