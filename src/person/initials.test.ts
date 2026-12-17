import { describe, expect, it } from 'vitest';
import { initialsOf } from './initials.js';

describe('a person\'s initials', () => {
    it('are the first letters of the name\'s first and last words', () => {
        expect(initialsOf('Ada Lovelace')).toBe('AL');
        expect(initialsOf('  ada  ')).toBe('A');
        expect(initialsOf('Grace Brewster Hopper')).toBe('GH');
        expect(initialsOf("'Anna Kowalska'")).toBe('AK');
        expect(initialsOf('Анна Ковальская')).toBe('АК');
        expect(initialsOf('Ada (Sales) -')).toBe('AS');
    });

    it('leave out the service that sent for the person, but not a name with Via in it', () => {
        expect(initialsOf('Ada Lovelace via Partners')).toBe('AL');
        expect(initialsOf('Maria Via Rossi')).toBe('MR');
    });

    it('come from the address where there is no name', () => {
        expect(initialsOf('', 'ada.lovelace@example.test')).toBe('AL');
        expect(initialsOf('  ', 'ada_m-lovelace+news@example.test')).toBe('AL');
        expect(initialsOf('', 'ada@example.test')).toBe('A');
        expect(initialsOf('"-"', 'info@example.test')).toBe('I');
        expect(initialsOf('', '+49170@example.test')).toBe('4');
    });

    it('a name is never overruled by the address, and an address written as the name is read as one', () => {
        expect(initialsOf('Ada', 'grace.hopper@example.test')).toBe('A');
        expect(initialsOf('ada.lovelace@example.test')).toBe('AL');
    });

    it('are none where neither has a letter', () => {
        expect(initialsOf('')).toBe('');
        expect(initialsOf('...', null)).toBe('');
        expect(initialsOf('', 'not an address')).toBe('');
        expect(initialsOf('', '-@example.test')).toBe('');
    });
});
