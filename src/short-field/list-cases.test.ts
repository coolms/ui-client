import { describe, expect, it } from 'vitest';
import { LIST_ENTER_CASES } from './list-cases.js';

/** The numbers of each list count on from 1, and a list ends at any line that is none of it. */
function counts(lines: readonly string[]): boolean {
    let next = 1;
    return lines.every((line) => {
        const number = /^(\d+)\. /.exec(line)?.[1];
        if (number === undefined) {
            next = 1;
            return true;
        }
        return Number(number) === next++;
    });
}

describe('the cases of Enter in a list', () => {
    it.each(LIST_ENTER_CASES.map((one) => [one.name, one] as const))('%s', (_name, { before, after }) => {
        for (const lines of [before, after]) {
            expect(lines.join('\n').split('|')).toHaveLength(2);
            expect(counts(lines.map((line) => line.replace('|', '')))).toBe(true);
        }
        // Enter adds a line, or takes the sign of an empty one; no word is lost or changed.
        const words = (lines: readonly string[]) => lines.map((line) => line.replace('|', '').replace(/^(?:\u2022|\d+\.) /, '')).join('');
        expect(words(after)).toBe(words(before));
        expect([before.length, before.length + 1]).toContain(after.length);
    });
    it('each has a name of its own', () => {
        expect(new Set(LIST_ENTER_CASES.map(({ name }) => name)).size).toBe(LIST_ENTER_CASES.length);
    });
});
