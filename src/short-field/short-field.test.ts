import { describe, expect, it } from 'vitest';
import { declareActions } from '../editor-actions/editor-actions.js';
import { SHORT_FIELD_NARROW, SHORT_TOOLS, shortFieldShown, shortTools, typedFormat } from './short-field.js';

const ALL = SHORT_TOOLS.map((tool) => tool.id);
const typed = (line: string, allowed: readonly string[] = ALL) => {
    const made = typedFormat(line, allowed);
    return made === null ? null : [made.id, line.slice(0, made.from), made.text];
};

describe('the tools of the short field', () => {
    it('stand in one order, and only those the server lists', () => {
        expect(ALL).toEqual(['bold', 'italic', 'strike', 'link', 'code', 'bulletList', 'orderedList', 'blockquote']);
        expect(shortTools(['blockquote', 'bold', 'table']).map((tool) => tool.id)).toEqual(['bold', 'blockquote']);
        expect(shortTools([])).toEqual([]);
    });
    it('can be declared as actions: no two on the same keys', () => {
        expect(declareActions(SHORT_TOOLS.map((tool) => ({ ...tool, command: () => undefined }))).size).toBe(8);
    });
});

describe('formatting as one types', () => {
    it('one asterisk on each side is bold, and two are too', () => {
        expect(typed('come *on Thursday*')).toEqual(['bold', 'come ', 'on Thursday']);
        expect(typed('come **on Thursday**')).toEqual(['bold', 'come ', 'on Thursday']);
        expect(typed('*a*')).toEqual(['bold', '', 'a']);
        for (const before of ['(', '-', 'so -', '"', '\u201c', 'so \u2014', 'so\u2014']) expect(typed(`${before}*now*`), before).toEqual(['bold', before, 'now']);
    });
    it('is not bold before the second of two closing asterisks', () => {
        expect(typed('come **on Thursday*')).toBeNull();
        expect(typed('**')).toBeNull();
        expect(typed('****')).toBeNull();
    });
    it('underscores are italic, two tildes strike, a backtick is code', () => {
        expect(typed('come _today_')).toEqual(['italic', 'come ', 'today']);
        expect(typed('at ~~9~~')).toEqual(['strike', 'at ', '9']);
        expect(typed('run `a_b_`')).toEqual(['code', 'run ', 'a_b_']);
    });
    it('sums, names and loose signs stay as typed', () => {
        for (const line of ['https://example.test/_next_', '/src/*a*', 'file._x_', 'https://example.test/a-_b_', 'well-*known*', '2*3*', 'snake_case_', 'Straße*x*', 'a * b *', '*word *', '* word*', 'come *on\nThursday*']) expect(typed(line), line).toBeNull();
    });
    it('a sign and a space begin a list or a quote, at the start of a line alone', () => {
        expect(typed('- ')).toEqual(['bulletList', '', '']);
        expect(typed('* ')).toEqual(['bulletList', '', '']);
        expect(typed('1. ')).toEqual(['orderedList', '', '']);
        expect(typed('> ')).toEqual(['blockquote', '', '']);
        for (const line of ['a - ', '-', '2026. ', ' - ']) expect(typed(line), line).toBeNull();
    });
    it('what the server does not list stays as typed', () => {
        expect(typed('*a*', ['italic'])).toBeNull();
        expect(typed('- ', ['bold'])).toBeNull();
    });
});

describe('where the tools stand', () => {
    const wide = { width: 900, selected: false, pinned: false };
    const narrow = { ...wide, width: 390 };
    it('wide: over the selected words, or in the bar that Aa opened, never both', () => {
        expect(shortFieldShown(wide)).toEqual({ tools: null, opener: 'button' });
        expect(shortFieldShown({ ...wide, selected: true }).tools).toBe('over');
        expect(shortFieldShown({ ...wide, pinned: true }).tools).toBe('bar');
        expect(shortFieldShown({ ...wide, selected: true, pinned: true }).tools).toBe('bar');
    });
    it('narrow: a row at the keyboard while words are selected or Formatting keeps it, and no Aa', () => {
        expect(shortFieldShown(narrow)).toEqual({ tools: null, opener: 'attach-entry' });
        expect(shortFieldShown({ ...narrow, selected: true })).toEqual({ tools: 'keyboard', opener: 'attach-entry' });
        expect(shortFieldShown({ ...narrow, pinned: true }).tools).toBe('keyboard');
    });
    it('a phone held sideways has nothing over a selection either', () => {
        expect(shortFieldShown({ ...wide, touch: true, selected: true })).toEqual({ tools: 'keyboard', opener: 'attach-entry' });
    });
    it('turns at its own width', () => {
        expect(shortFieldShown({ ...wide, width: SHORT_FIELD_NARROW }).opener).toBe('button');
        expect(shortFieldShown({ ...wide, width: SHORT_FIELD_NARROW - 1 }).opener).toBe('attach-entry');
    });
    it('a text without formatting has neither tools nor their opener', () => {
        expect(shortFieldShown({ ...wide, selected: true, pinned: true, formatted: false })).toEqual({ tools: null, opener: null });
    });
});
