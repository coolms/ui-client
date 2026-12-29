import { describe, expect, it } from 'vitest';
import {
    END_BEFORE_START,
    formatDate,
    formatDayMonth,
    formatListDate,
    formatTime,
    openPicker,
    parseDate,
    parseTime,
    periodLabel,
    periodText,
    pickerMonth,
    pickerOffered,
    pickerReduce,
    pickerResult,
    todayIn,
    type PeriodProfile,
    type PeriodValue,
    shortMonthNames,
} from './period.js';

const NAMED: PeriodProfile = { dateFormat: 'd MMM yyyy', timeFormat: '24h', timeZone: 'Europe/Berlin' };
const NUMERIC: PeriodProfile = { dateFormat: 'yyyy-MM-dd', timeFormat: '24h', timeZone: 'Europe/Berlin' };

describe("the period in the profile's formats", () => {
    it('keeps the formats it was lifted with', () => {
        expect(formatDate('2026-11-09', 'dd.MM.yyyy')).toBe('09.11.2026');
        expect(formatDate('2026-11-09', 'yyyy-MM-dd')).toBe('2026-11-09');
        expect(formatDate('2026-11-09', 'd MMM yyyy')).toBe('9 Nov 2026');
        expect(parseDate('9 Nov 2026', 'd MMM yyyy')).toBe('2026-11-09');
        expect(parseDate('31.02.2026', 'dd.MM.yyyy')).toBeNull();
        expect(formatTime('13:05', '12h')).toBe('1:05 PM');
        expect(parseTime('1:05 pm')).toBe('13:05');
        expect(parseTime('25:00')).toBeNull();
    });

    it("a profile of yyyy-MM-dd never shows the device's 09.11.2026", () => {
        const value: PeriodValue = { start: '2026-11-09', end: '2026-11-09', allDay: true };
        expect(periodText(value, NUMERIC)).toBe('2026-11-09');
        expect(periodText(value, NUMERIC)).not.toContain('09.11.2026');
    });
});

describe('a date without its year', () => {
    it.each([
        ['yyyy-MM-dd', '12-22', '2025-12-22'], ['dd.MM.yyyy', '22.12', '22.12.2025'], ['dd/MM/yyyy', '22/12', '22/12/2025'],
        ['MM/dd/yyyy', '12/22', '12/22/2025'], ['dd MMM yyyy', '22 Dec', '22 Dec 2025'], ['MMM d, yyyy', 'Dec 22', 'Dec 22, 2025'],
        [null, '12-22', '2025-12-22'], ['', '12-22', '2025-12-22'],
    ])('keeps the order and the signs of %s', (format, short, full) => {
        expect(formatDayMonth('2026-12-22', format)).toBe(short);
        expect(formatListDate('2026-12-22', format, '2026-12-29')).toBe(short);
        expect(formatListDate('2025-12-22', format, '2026-12-29')).toBe(full);
    });

    it.each([
        ['yyyy-MM-dd', '07-04'], ['dd.MM.yyyy', '04.07'], ['dd/MM/yyyy', '04/07'], ['MM/dd/yyyy', '07/04'],
        ['dd MMM yyyy', '04 Jul'], ['MMM d, yyyy', 'Jul 4'], ['d MMM yyyy', '4 Jul'],
    ])('writes a day of one figure as %s does', (format, short) => {
        expect(formatDayMonth('2026-07-04', format)).toBe(short);
    });

    it('says the year from the first day of the next one, and of a day that is still to come', () => {
        expect(formatListDate('2026-12-31', 'dd.MM.yyyy', '2026-12-31')).toBe('31.12');
        expect(formatListDate('2026-12-31', 'dd.MM.yyyy', '2027-01-01')).toBe('31.12.2026');
        expect(formatListDate('2027-01-02', 'dd.MM.yyyy', '2026-12-31')).toBe('02.01.2027');
        expect(formatListDate('2027-01-02', 'dd.MM.yyyy', '2027-01-03')).toBe('02.01');
    });

    it('leaves what is not a date as it is', () => {
        expect(formatDayMonth('soon', 'dd.MM.yyyy')).toBe('soon');
        expect(formatListDate('', 'dd.MM.yyyy', '2026-12-29')).toBe('');
    });

    it('writes the month in the language of the person', () => {
        const german = shortMonthNames('de');
        expect(german).toHaveLength(12);
        expect(formatDayMonth('2026-05-01', 'd MMM yyyy', german)).toBe('1 Mai');
        expect(shortMonthNames('en-GB')[8]).toBe('Sep');
        expect(shortMonthNames('en-GB')).toEqual(shortMonthNames('en-US'));
        expect(shortMonthNames('no language')).toEqual(shortMonthNames('en'));
    });
});

describe("the period field's text", () => {
    const allDay = (start: string, end: string): PeriodValue => ({ start, end, allDay: true });
    const timed = (start: string, end: string): PeriodValue => ({ start, end, allDay: false });

    it('reads compactly with a named-month profile', () => {
        expect(periodText(allDay('2026-11-09', '2026-11-11'), NAMED)).toBe('9-11 Nov 2026');
        expect(periodText(timed('2026-11-09T10:00:00', '2026-11-09T11:00:00'), NAMED)).toBe('9 Nov, 10:00-11:00');
        expect(periodText(allDay('2026-11-09', '2026-11-09'), NAMED)).toBe('9 Nov 2026');
    });

    it('names both dates and times when it spans days, and both years when they differ', () => {
        expect(periodText(timed('2026-11-09T10:00:00', '2026-11-11T11:00:00'), NAMED)).toBe('9 Nov, 10:00 → 11 Nov, 11:00');
        expect(periodText(allDay('2026-11-30', '2026-12-02'), NAMED)).toBe('30 Nov → 2 Dec 2026');
        expect(periodText(allDay('2026-12-30', '2027-01-02'), NAMED)).toBe('30 Dec 2026 → 2 Jan 2027');
    });

    it('follows 12 hour time, and a numeric format at each end', () => {
        expect(periodText(timed('2026-11-09T10:00:00', '2026-11-09T13:30:00'), { ...NAMED, timeFormat: '12h' }))
            .toBe('9 Nov, 10:00 AM-1:30 PM');
        // A numeric format: both ends whole, joined by the word in the person's language, never an arrow.
        expect(periodText(allDay('2026-11-09', '2026-11-11'), NUMERIC)).toBe('2026-11-09 to 2026-11-11');
        expect(periodText(timed('2026-11-09T10:00:00', '2026-11-11T11:00:00'), NUMERIC)).toBe('2026-11-09, 10:00 to 2026-11-11, 11:00');
        expect(periodText(allDay('2026-11-09', '2026-11-11'), { ...NUMERIC, dateFormat: 'dd.MM.yyyy', words: { to: 'bis' } }))
            .toBe('09.11.2026 bis 11.11.2026');
        expect(periodLabel(allDay('2026-11-09', '2026-11-11'), { ...NUMERIC, words: { to: 'bis' } })).toBe('2026-11-09 bis 2026-11-11');
    });

    it('has a spoken label apart from its text, with no arrow or bare dash', () => {
        expect(periodLabel(allDay('2026-11-09', '2026-11-11'), NAMED)).toBe('9 to 11 Nov 2026');
        expect(periodLabel(timed('2026-11-09T10:00:00', '2026-11-11T11:00:00'), NAMED)).toBe('9 Nov, 10:00 to 11 Nov, 11:00');
        expect(periodLabel({ start: '', end: '', allDay: true }, NAMED)).toBe('No period chosen');
    });
});

describe('the period picker', () => {
    const open = (): ReturnType<typeof openPicker> =>
        openPicker({ start: '2026-11-09T10:00:00', end: '2026-11-09T11:00:00', allDay: false });

    it('chooses the first and last day on one calendar; an earlier second day swaps them', () => {
        let s = pickerReduce(open(), { type: 'day', date: '2026-11-12' });
        expect(s.choosingEnd).toBe(true);
        s = pickerReduce(s, { type: 'day', date: '2026-11-15' });
        expect([s.start, s.end, s.choosingEnd]).toEqual(['2026-11-12', '2026-11-15', false]);
        s = pickerReduce(pickerReduce(s, { type: 'day', date: '2026-11-20' }), { type: 'day', date: '2026-11-18' });
        expect([s.start, s.end]).toEqual(['2026-11-18', '2026-11-20']);
    });

    it('a first day pressed starts a new range on it, whatever the length was', () => {
        const two = openPicker({ start: '2026-11-09T10:00:00', end: '2026-11-10T11:00:00', allDay: false });
        const s = pickerReduce(two, { type: 'day', date: '2026-11-20' });
        expect([s.start, s.end, s.choosingEnd]).toEqual(['2026-11-20', '2026-11-20', true]);
    });

    it('moves the end with a moved start time, keeping the length, into the next day past midnight', () => {
        const later = pickerReduce(open(), { type: 'time', side: 'start', raw: '15:30' });
        expect(pickerResult(later)).toEqual({ kind: 'value', value: { start: '2026-11-09T15:30:00', end: '2026-11-09T16:30:00', allDay: false } });
        const earlier = pickerReduce(open(), { type: 'time', side: 'start', raw: '08:15' });
        expect([earlier.start, earlier.end, earlier.endTime]).toEqual(['2026-11-09', '2026-11-09', '09:15']);
        const late = pickerReduce(open(), { type: 'time', side: 'start', raw: '23:30' });
        expect([late.end, late.endTime]).toEqual(['2026-11-10', '00:30']);
        const spans = openPicker({ start: '2026-11-09T10:00:00', end: '2026-11-11T09:00:00', allDay: false });
        const moved = pickerReduce(spans, { type: 'time', side: 'start', raw: '12:00' });
        expect([moved.end, moved.endTime]).toEqual(['2026-11-11', '11:00']);
    });

    it('moves the start alone when the period did not stand, and never moves an end chosen itself', () => {
        const early = pickerReduce(open(), { type: 'time', side: 'end', raw: '09:00' });
        const s = pickerReduce(early, { type: 'time', side: 'start', raw: '08:00' });
        expect([s.startTime, s.end, s.endTime]).toEqual(['08:00', '2026-11-09', '09:00']);
        const end = pickerReduce(open(), { type: 'time', side: 'end', raw: '12:00' });
        expect([end.startTime, end.endTime]).toEqual(['10:00', '12:00']);
        const day = openPicker({ start: '2026-11-09', end: '2026-11-11', allDay: true });
        const kept = pickerReduce(day, { type: 'time', side: 'start', raw: '23:00' });
        expect([kept.start, kept.end]).toEqual(['2026-11-09', '2026-11-11']);
    });

    it('opens an empty picker on the day it is given, never on 1970, and on today without one', () => {
        const empty: PeriodValue = { start: '', end: '', allDay: false };
        const onStart = openPicker(empty, '2026-12-15');
        expect([onStart.month, onStart.focus]).toEqual(['2026-12', '2026-12-15']);
        const bare = openPicker(empty);
        expect(bare.month.startsWith('1970')).toBe(false);
        expect(bare.month).toBe(todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date()).slice(0, 7));
        expect(openPicker(empty, 'not a date').month.startsWith('1970')).toBe(false);
        // A value chosen wins over the day given.
        expect(openPicker({ start: '2027-03-02', end: '2027-03-02', allDay: true }, '2026-12-15').month).toBe('2027-03');
    });

    it('gives the value back unchanged when nothing was changed', () => {
        const value: PeriodValue = { start: '2026-11-09T10:00:00', end: '2026-11-09T11:00:00', allDay: false };
        expect(pickerResult(openPicker(value))).toEqual({ kind: 'value', value });
        const day: PeriodValue = { start: '2026-11-09', end: '2026-11-11', allDay: true };
        expect(pickerResult(openPicker(day))).toEqual({ kind: 'value', value: day });
    });

    it('refuses a time that is not one, and an end before its start, with sentences', () => {
        const bad = pickerReduce(open(), { type: 'time', side: 'end', raw: '25:00' });
        expect(pickerResult(bad)).toEqual({ kind: 'refused', reason: 'This is not a time: 25:00' });
        const early = pickerReduce(open(), { type: 'time', side: 'end', raw: '09:00' });
        expect(pickerResult(early)).toEqual({ kind: 'refused', reason: END_BEFORE_START });
        expect(pickerResult(pickerReduce(early, { type: 'time', side: 'end', raw: '12:00' })).kind).toBe('value');
    });

    it("draws the month from Monday with each day's place, the hovered day while the last is chosen", () => {
        let s = pickerReduce(open(), { type: 'day', date: '2026-11-10' });
        s = pickerReduce(s, { type: 'hover', date: '2026-11-12' });
        const days = pickerMonth(s, '2026-11-11').flat();
        expect(days[0]!.date).toBe('2026-10-26');
        const role = (date: string): string | null => days.find(d => d.date === date)!.role;
        expect([role('2026-11-10'), role('2026-11-11'), role('2026-11-12'), role('2026-11-13')]).toEqual(['start', 'inside', 'end', null]);
        expect(days.find(d => d.date === '2026-11-11')!.today).toBe(true);
        expect(days.find(d => d.date === '2026-10-31')!.inMonth).toBe(false);
    });

    it('moves between months, the keyboard with them', () => {
        const next = pickerReduce(open(), { type: 'month', delta: 1 });
        expect([next.month, next.focus]).toEqual(['2026-12', '2026-12-09']);
        expect(pickerReduce(next, { type: 'key', key: 'ArrowDown' }).month).toBe('2026-12');
        expect(pickerReduce(open(), { type: 'month', delta: 2 }).month).toBe('2027-01');
        // A day of the month either side clicked (30 Nov while December is shown): the next month shows January
        // with the keyboard on 30 Jan, together.
        let edge = pickerReduce(open(), { type: 'month', delta: 1 });
        edge = pickerReduce(edge, { type: 'day', date: '2026-11-30' });
        edge = { ...edge, month: '2026-12' };
        const after = pickerReduce(edge, { type: 'month', delta: 1 });
        expect([after.month, after.focus]).toEqual(['2027-01', '2027-01-30']);
        expect(pickerReduce(after, { type: 'month', delta: 1 }).focus).toBe('2027-02-28');
        expect(pickerReduce(open(), { type: 'month', delta: -11 }).month).toBe('2025-12');
    });

    it("knows today in the person's zone, from the instant it is given", () => {
        const instant = new Date('2026-11-09T23:30:00Z');
        expect(todayIn('Europe/Berlin', instant)).toBe('2026-11-10');
        expect(todayIn('America/New_York', instant)).toBe('2026-11-09');
    });

    it("keeps a refused time refused at its own end, whatever the other end does", () => {
        let s = pickerReduce(open(), { type: 'time', side: 'start', raw: '25:00' });
        s = pickerReduce(s, { type: 'time', side: 'end', raw: '12:00' });
        expect(pickerResult(s)).toEqual({ kind: 'refused', reason: 'This is not a time: 25:00' });
        s = pickerReduce(s, { type: 'time', side: 'start', raw: '11:00' });
        expect(pickerResult(s)).toEqual({ kind: 'value', value: { start: '2026-11-09T11:00:00', end: '2026-11-09T12:00:00', allDay: false } });
    });

    it("moves the keyboard by day, week and month, the month following, and Enter chooses", () => {
        let s = open();
        expect(s.focus).toBe('2026-11-09');
        s = pickerReduce(s, { type: 'key', key: 'ArrowRight' });
        s = pickerReduce(s, { type: 'key', key: 'ArrowDown' });
        expect(s.focus).toBe('2026-11-17');
        s = pickerReduce(s, { type: 'key', key: 'Home' });
        expect(s.focus).toBe('2026-11-16');
        s = pickerReduce(s, { type: 'key', key: 'End' });
        expect(s.focus).toBe('2026-11-22');
        s = pickerReduce(s, { type: 'key', key: 'PageDown' });
        expect([s.focus, s.month]).toEqual(['2026-12-22', '2026-12']);
        s = pickerReduce(pickerReduce(s, { type: 'key', key: 'Enter' }), { type: 'key', key: 'ArrowRight' });
        s = pickerReduce(s, { type: 'key', key: 'Enter' });
        expect([s.start, s.end]).toEqual(['2026-12-22', '2026-12-23']);
        expect(pickerMonth(s, '2026-12-01').flat().find(d => d.focused)!.date).toBe('2026-12-23');
    });
});

describe("the month names in the person's language", () => {
    const DE = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];
    it('leaves the name of a month as it is, whatever letters it holds', () => {
        const fr = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

        expect(formatDate('2026-12-31', 'd MMM yyyy', fr)).toBe('31 déc. 2026');
        expect(formatDate('2026-12-31', 'dd MMM yyyy', fr)).toBe('31 déc. 2026');
        expect(formatDate('2026-01-05', 'd.MM.yyyy, MMM', ['$& dd MM yyyy', ...fr.slice(1)])).toBe('5.01.2026, $& dd MM yyyy');
    });

    it('names the months in the words given, English when none or not twelve', () => {
        const de: PeriodProfile = { ...NAMED, words: { to: 'bis', months: DE } };
        expect(periodText({ start: '2026-03-09', end: '2026-03-11', allDay: true }, de)).toBe('9-11 März 2026');
        expect(periodText({ start: '2026-10-30', end: '2026-12-02', allDay: true }, de)).toBe('30 Okt. → 2 Dez. 2026');
        expect(periodLabel({ start: '2026-12-09T10:00:00', end: '2026-12-09T11:00:00', allDay: false }, de)).toBe('9 Dez., 10:00 bis 11:00');
        expect(formatDate('2026-05-01', 'd MMM yyyy', DE)).toBe('1 Mai 2026');
        expect(periodText({ start: '2026-03-09', end: '2026-03-11', allDay: true }, { ...NAMED, words: { months: ['x'] } })).toBe('9-11 Mar 2026');
    });
});

describe("the period in the profile's order", () => {
    const US: PeriodProfile = { dateFormat: 'MMM d, yyyy', timeFormat: '12h', timeZone: 'America/New_York' };

    it("puts the month first when the format does", () => {
        expect(periodText({ start: '2026-11-09', end: '2026-11-11', allDay: true }, US)).toBe('Nov 9-11, 2026');
        expect(periodText({ start: '2026-11-09', end: '2026-11-09', allDay: true }, US)).toBe('Nov 9, 2026');
        expect(periodText({ start: '2026-11-09T10:00:00', end: '2026-11-09T11:00:00', allDay: false }, US)).toBe('Nov 9, 10:00 AM-11:00 AM');
    });

    it("speaks a numeric profile's dates whole, never splitting them at their own dashes", () => {
        expect(periodLabel({ start: '2026-11-09', end: '2026-11-11', allDay: true }, NUMERIC)).toBe('2026-11-09 to 2026-11-11');
        expect(periodLabel({ start: '2026-11-09T10:00:00', end: '2026-11-09T11:00:00', allDay: false }, NUMERIC)).toBe('2026-11-09, 10:00 to 11:00');
    });
});

describe('a picker that offers only some days', () => {
    // A daily series from 2026-12-15 whose occurrences in December the host was told: the 15th to the 31st.
    const december = new Set(Array.from({ length: 17 }, (_, i) => `2026-12-${String(15 + i).padStart(2, '0')}`));
    const empty: PeriodValue = { start: '', end: '', allDay: true };

    it('marks the days offered, and every day when it is told none', () => {
        const days = pickerMonth(openPicker(empty, '2026-12-15', december), '2026-12-15').flat();
        expect(days.find((d) => d.date === '2026-12-14')!.offered).toBe(false);
        expect(days.find((d) => d.date === '2026-12-15')!.offered).toBe(true);
        expect(days.find((d) => d.date === '2026-12-31')!.offered).toBe(true);
        expect(pickerMonth(openPicker(empty, '2026-12-15'), '2026-12-15').flat().every((d) => d.offered)).toBe(true);
    });

    it('refuses a day not offered, by a press or the keyboard, and takes one that is', () => {
        const open = openPicker(empty, '2026-12-15', december);
        const pressed = pickerReduce(open, { type: 'day', date: '2026-12-10' });
        expect(pressed.start).toBe('');
        expect(pressed.focus).toBe('2026-12-10');
        const keyed = pickerReduce(pressed, { type: 'key', key: 'Enter' });
        expect(keyed.start).toBe('');
        const taken = pickerReduce(open, { type: 'day', date: '2026-12-20' });
        expect(taken.start).toBe('2026-12-20');
    });

    it('takes the days of another month once the host is told them', () => {
        const january = pickerReduce(openPicker(empty, '2026-12-15', december), { type: 'month', delta: 1 });
        // Until the host is told January's days, none of January is offered.
        expect(pickerMonth(january, '2026-12-15').flat().filter((d) => d.inMonth).some((d) => d.offered)).toBe(false);
        const told = pickerOffered(january, new Set(['2027-01-05']));
        expect(pickerMonth(told, '2026-12-15').flat().filter((d) => d.offered).map((d) => d.date)).toEqual(['2027-01-05']);
        expect(pickerReduce(told, { type: 'day', date: '2027-01-05' }).start).toBe('2027-01-05');
        expect(pickerOffered(told, null).offered).toBeNull();
    });
});
