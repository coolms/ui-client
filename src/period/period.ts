/**
 * The period: one field for when something happens, a first and last day with times beside them when it is not all
 * day. Without a framework: the value, its text in the person's profile formats, the picker as a reducer and the
 * month the picker draws. The value is wall-clock time as forms keep it (no zone in it); the person's zone is an input,
 * used only to know which day is today. Nothing here reads the device's locale or clock on its own.
 */

/** A period as forms keep it: ISO wall-clock date-times, or dates (YYYY-MM-DD) when all day. */
export interface PeriodValue {
    readonly start: string;
    readonly end: string;
    readonly allDay: boolean;
}

/** The person's profile: the date format (tokens yyyy, MMM, MM, dd, d), 12 or 24 hour time, and their zone. */
export interface PeriodProfile {
    readonly dateFormat: string | null;
    readonly timeFormat: '12h' | '24h' | null;
    readonly timeZone: string | null;
    /**
     * Words in the person's language: `to`, joining the two ends of a span (default "to"); `months`, the twelve short
     * month names, January first (default English).
     */
    readonly words?: { readonly to?: string; readonly months?: readonly string[] };
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** Refused: an end before its start. */
export const END_BEFORE_START = 'The end is before the start.';
/** Refused: a time that is not one (the typed text follows). */
export const NOT_A_TIME = 'This is not a time:';
/** Refused: a date that is not one in the profile's format (the typed text follows). */
export const NOT_A_DATE = 'This is not a date:';

function isValidDate(yyyy: string, MM: string, dd: string): boolean {
    const y = Number(yyyy), m = Number(MM), d = Number(dd);
    if (m < 1 || m > 12 || d < 1) return false;
    return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** A date (YYYY-MM-DD) in the profile's date format, MMM in the month names given; anything else unchanged. */
export function formatDate(date: string, format: string | null | undefined, months?: readonly string[]): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) return date;
    const [, yyyy, MM, dd] = m;
    const parts: Record<string, string> = {
        yyyy: yyyy!, MMM: monthName(date, months), MM: MM!, dd: dd!, d: String(parseInt(dd!, 10)),
    };

    // In one pass: the name of a month may hold a letter that is a token too, as December has in French.
    return (format || 'yyyy-MM-dd').replace(/yyyy|MMM|MM|dd|d/g, token => parts[token]!);
}

/** The same date without its year, in the order and with the signs of the profile's format: "22.12", "12/22", "Dec 22". */
export function formatDayMonth(date: string, format: string | null | undefined, months?: readonly string[]): string {
    return formatDate(date, (format || 'yyyy-MM-dd').replace(/^yyyy[^A-Za-z]*|[^A-Za-z]*yyyy$/g, ''), months);
}

/**
 * A date as a list says it: without its year in the year of `today` (YYYY-MM-DD, the person's day), with it in any other.
 * What a list says instead for the last days, such as a time or a weekday, is the list's own.
 */
export function formatListDate(
    date: string, format: string | null | undefined, today: string, months?: readonly string[],
): string {
    return date.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(date, format, months) : formatDate(date, format, months);
}

const MONTHS_OF = new Map<string, readonly string[]>();

/**
 * The twelve short month names of a language (a BCP 47 tag), January first, as `months` takes them. English is one here:
 * British and American differ in September alone. A tag that is none gives the English names.
 */
export function shortMonthNames(language: string): readonly string[] {
    const known = MONTHS_OF.get(language);
    if (known) return known;
    let names: readonly string[] = MONTH_SHORT;
    if (!/^en\b/i.test(language)) {
        try {
            const write = new Intl.DateTimeFormat(language, { month: 'short', timeZone: 'UTC' });
            names = MONTH_SHORT.map((_, month) => write.format(Date.UTC(2026, month, 1)));
        } catch {
            names = MONTH_SHORT;
        }
    }
    MONTHS_OF.set(language, names);
    return names;
}

/** A date typed in the profile's format, as YYYY-MM-DD; '' when empty; null when it is not a date. */
export function parseDate(raw: string, format: string | null | undefined): string | null {
    const input = (raw ?? '').trim();
    if (!input) return '';
    const fmt = format || 'yyyy-MM-dd';
    const groups: Array<'yyyy' | 'MMM' | 'MM' | 'dd' | 'd'> = [];
    let regex = '^';
    let i = 0;
    while (i < fmt.length) {
        if (fmt.startsWith('yyyy', i)) { groups.push('yyyy'); regex += '(\\d{4})'; i += 4; continue; }
        if (fmt.startsWith('MMM', i)) { groups.push('MMM'); regex += '([A-Za-z]{3,9})'; i += 3; continue; }
        if (fmt.startsWith('MM', i)) { groups.push('MM'); regex += '(\\d{1,2})'; i += 2; continue; }
        if (fmt.startsWith('dd', i)) { groups.push('dd'); regex += '(\\d{1,2})'; i += 2; continue; }
        if (fmt[i] === 'd') { groups.push('d'); regex += '(\\d{1,2})'; i += 1; continue; }
        regex += fmt[i]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        i += 1;
    }
    const m = new RegExp(regex + '$').exec(input);
    if (!m) return null;
    let yyyy = '', MM = '', dd = '';
    for (let g = 0; g < groups.length; g++) {
        const captured = m[g + 1]!;
        const group = groups[g];
        if (group === 'yyyy') yyyy = captured;
        else if (group === 'MMM') {
            const idx = MONTH_SHORT.findIndex(s => s.toLowerCase() === captured.slice(0, 3).toLowerCase());
            if (idx < 0) return null;
            MM = String(idx + 1).padStart(2, '0');
        } else if (group === 'MM') MM = captured.padStart(2, '0');
        else dd = captured.padStart(2, '0');
    }
    if (!yyyy || !MM || !dd || !isValidDate(yyyy, MM, dd)) return null;
    return `${yyyy}-${MM}-${dd}`;
}

/** A time (HH:mm) in the profile's 12 or 24 hour form; anything else unchanged. */
export function formatTime(time: string, format: '12h' | '24h' | null | undefined): string {
    const m = /^(\d{2}):(\d{2})$/.exec(time);
    if (!m) return time;
    const [, HH, mm] = m;
    if (format !== '12h') return `${HH}:${mm}`;
    const hour = parseInt(HH, 10);
    return `${hour % 12 === 0 ? 12 : hour % 12}:${mm} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** A time typed in either form, as HH:mm; '' when empty; null when it is not a time. */
export function parseTime(raw: string): string | null {
    const input = (raw ?? '').trim();
    if (!input) return '';
    const pad = (n: number): string => String(n).padStart(2, '0');
    const m12 = /^(\d{1,2}):(\d{2})\s*([AaPp])\.?\s*[Mm]\.?$/.exec(input);
    if (m12) {
        let hh = parseInt(m12[1]!, 10);
        const mm = parseInt(m12[2]!, 10);
        if (hh < 1 || hh > 12 || mm > 59) return null;
        if (hh === 12) hh = 0;
        if (m12[3]!.toLowerCase() === 'p') hh += 12;
        return `${pad(hh)}:${pad(mm)}`;
    }
    const m24 = /^(\d{1,2}):(\d{2})$/.exec(input);
    if (m24) {
        const hh = parseInt(m24[1]!, 10);
        const mm = parseInt(m24[2]!, 10);
        if (hh > 23 || mm > 59) return null;
        return `${pad(hh)}:${pad(mm)}`;
    }
    return null;
}

/** A value's parts: the dates (YYYY-MM-DD) and, unless all day, the times (HH:mm). */
export function periodParts(value: PeriodValue): { startDate: string; startTime: string; endDate: string; endTime: string } {
    const part = (iso: string): [string, string] => {
        const date = iso.slice(0, 10);
        const t = /T(\d{2}:\d{2})/.exec(iso);
        return [date, t ? t[1]! : ''];
    };
    const [startDate, startTime] = part(value.start);
    const [endDate, endTime] = part(value.end);
    return value.allDay ? { startDate, startTime: '', endDate, endTime: '' } : { startDate, startTime, endDate, endTime };
}

/** How a named-month profile orders a day and its month, and joins the year: "9 Nov 2026" or "Nov 9, 2026". */
function namedOrder(format: string): { monthFirst: boolean; yearJoin: string } {
    const month = format.indexOf('MMM');
    const day = format.search(/d/);
    const monthFirst = month >= 0 && day >= 0 && month < day;
    return { monthFirst, yearJoin: monthFirst ? ', ' : ' ' };
}

function monthName(date: string, months?: readonly string[]): string {
    const i = parseInt(date.slice(5, 7), 10) - 1;
    return months?.length === 12 ? months[i]! : MONTH_SHORT[i]!;
}

function dayOf(date: string): number {
    return parseInt(date.slice(8, 10), 10);
}

/**
 * The period in words, with the joins given: `to` between the two ends of a day range or a time range, `span`
 * between the two ends when it spans days. The text and the spoken label are both built here, from the parts.
 */
function periodWords(value: PeriodValue, profile: PeriodProfile, to: string, span: string): string {
    const { startDate, startTime, endDate, endTime } = periodParts(value);
    if (!startDate) return '';
    const t = (time: string): string => formatTime(time, profile.timeFormat);
    const format = profile.dateFormat ?? '';
    const sameDay = startDate === endDate || !endDate;
    const last = endDate || startDate;
    if (!format.includes('MMM')) {
        // A numeric format: both ends whole, joined by the word, never an arrow ("2026-11-09 to 2026-11-11").
        const join = ` ${profile.words?.to ?? 'to'} `;
        const d = (date: string): string => formatDate(date, profile.dateFormat);
        if (value.allDay) return sameDay ? d(startDate) : `${d(startDate)}${join}${d(last)}`;
        return sameDay ? `${d(startDate)}, ${t(startTime)}${to}${t(endTime)}` : `${d(startDate)}, ${t(startTime)}${join}${d(last)}, ${t(endTime)}`;
    }
    const { monthFirst, yearJoin } = namedOrder(format);
    const mn = (date: string): string => monthName(date, profile.words?.months);
    const dm = (date: string): string => (monthFirst ? `${mn(date)} ${dayOf(date)}` : `${dayOf(date)} ${mn(date)}`);
    const y = (date: string): string => date.slice(0, 4);
    const sameYear = y(startDate) === y(last);
    if (value.allDay) {
        if (sameDay) return `${dm(startDate)}${yearJoin}${y(startDate)}`;
        if (sameYear && startDate.slice(5, 7) === last.slice(5, 7)) {
            const days = `${dayOf(startDate)}${to}${dayOf(last)}`;
            return monthFirst ? `${mn(startDate)} ${days}${yearJoin}${y(last)}` : `${days} ${mn(startDate)}${yearJoin}${y(last)}`;
        }
        return sameYear
            ? `${dm(startDate)}${span}${dm(last)}${yearJoin}${y(last)}`
            : `${dm(startDate)}${yearJoin}${y(startDate)}${span}${dm(last)}${yearJoin}${y(last)}`;
    }
    if (sameDay) return `${dm(startDate)}, ${t(startTime)}${to}${t(endTime)}`;
    return sameYear
        ? `${dm(startDate)}, ${t(startTime)}${span}${dm(last)}, ${t(endTime)}`
        : `${dm(startDate)}${yearJoin}${y(startDate)}, ${t(startTime)}${span}${dm(last)}${yearJoin}${y(last)}, ${t(endTime)}`;
}

/**
 * The field's text. With a profile date format that names the month (MMM), compact, in the format's order:
 * "9-11 Nov 2026" or "Nov 9-11, 2026", "9 Nov, 10:00-11:00", "9 Nov, 10:00 → 11 Nov, 11:00" (both years when they
 * differ). With a numeric format, both ends whole, joined by the word `to`: "2026-11-09 to 2026-11-11". Times in the profile's 12 or
 * 24 hour form.
 */
export function periodText(value: PeriodValue, profile: PeriodProfile): string {
    return periodWords(value, profile, '-', ' → ');
}

/** The field's accessible label: the same period spoken, built from its parts, with "to" for every range. */
export function periodLabel(value: PeriodValue, profile: PeriodProfile): string {
    const to = ` ${profile.words?.to ?? 'to'} `;
    return periodWords(value, profile, to, to) || 'No period chosen';
}

/** Today's date (YYYY-MM-DD) in a zone, at an instant; the instant is passed, never read from the clock here. */
export function todayIn(timeZone: string | null, now: Date): string {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timeZone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(now);
    const get = (type: string): string => parts.find(p => p.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
}

// ---- The picker ----------------------------------------------------------------------------------------------

/** The picker as it stands: the month shown, the days chosen so far, the times, and what was refused. */
export interface PickerState {
    readonly month: string;
    readonly start: string;
    readonly end: string;
    readonly startTime: string;
    readonly endTime: string;
    readonly allDay: boolean;
    /** Waiting for the last day: the first was chosen. */
    readonly choosingEnd: boolean;
    readonly hover: string | null;
    /** The day the keyboard is on. */
    readonly focus: string;
    /** What was refused at each end, kept until that end is put right. */
    readonly startRefusal: string | null;
    readonly endRefusal: string | null;
    /**
     * The days that may be chosen, as the host was told them (a series' occurrences in the month shown, for a date it
     * skips); null when any day may.
     */
    readonly offered: ReadonlySet<string> | null;
}

export type PickerEvent =
    | { readonly type: 'day'; readonly date: string }
    | { readonly type: 'hover'; readonly date: string | null }
    | { readonly type: 'month'; readonly delta: number }
    | { readonly type: 'time'; readonly side: 'start' | 'end'; readonly raw: string }
    | { readonly type: 'allDay'; readonly on: boolean }
    | { readonly type: 'focus'; readonly date: string }
    /** Arrows move a day or a week, PageUp/PageDown a month, Home/End to the week's ends; Enter or Space chooses. */
    | { readonly type: 'key'; readonly key: string };

/**
 * The picker opened on a value: its month, its days and times, and the days it offers (any when none are given). With no value chosen it opens on `opensOn` (the day the
 * host knows: an event's start, else today in the person's zone, see todayIn), never on a day zero; with neither,
 * on today as this device has it.
 */
export function openPicker(value: PeriodValue, opensOn?: string | null, offered?: ReadonlySet<string> | null): PickerState {
    const { startDate, startTime, endDate, endTime } = periodParts(value);
    const shown = startDate || (opensOn && /^\d{4}-\d{2}-\d{2}$/.test(opensOn) ? opensOn : todayIn(Intl.DateTimeFormat().resolvedOptions().timeZone, new Date()));
    return {
        month: shown.slice(0, 7),
        start: startDate,
        end: endDate || startDate,
        startTime: startTime || '09:00',
        endTime: endTime || '10:00',
        allDay: value.allDay,
        choosingEnd: false,
        hover: null,
        focus: shown,
        startRefusal: null,
        endRefusal: null,
        offered: offered ?? null,
    };
}

function shiftMonth(month: string, delta: number): string {
    const y = parseInt(month.slice(0, 4), 10), m = parseInt(month.slice(5, 7), 10) - 1 + delta;
    const date = new Date(Date.UTC(y, m, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

function addDays(date: string, days: number): string {
    const d = new Date(Date.UTC(parseInt(date.slice(0, 4), 10), parseInt(date.slice(5, 7), 10) - 1, parseInt(date.slice(8, 10), 10) + days));
    return d.toISOString().slice(0, 10);
}

function addMonths(date: string, months: number): string {
    const y = parseInt(date.slice(0, 4), 10), m = parseInt(date.slice(5, 7), 10) - 1 + months, day = parseInt(date.slice(8, 10), 10);
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/** The picker with the keyboard on `date`, the month following it. */
function focused(state: PickerState, date: string): PickerState {
    return { ...state, focus: date, month: date.slice(0, 7), hover: state.choosingEnd ? date : state.hover };
}

function minutesOf(time: string): number {
    return parseInt(time.slice(0, 2), 10) * 60 + parseInt(time.slice(3, 5), 10);
}

/**
 * The start moved to `time`, the end moved by the same amount so the period keeps its length (into the next day when
 * it crosses midnight). Only when the period stood, timed, with a valid end: otherwise the start alone moves.
 */
function movedStart(state: PickerState, time: string): PickerState {
    const valid = !state.allDay && state.start !== '' && state.end !== '' && state.endRefusal === null && state.startRefusal === null;
    const length = (Date.parse(`${state.end}T00:00:00Z`) - Date.parse(`${state.start}T00:00:00Z`)) / 60000
        + minutesOf(state.endTime) - minutesOf(state.startTime);
    if (!valid || !(length >= 0)) return { ...state, startTime: time };
    const endAt = minutesOf(time) + length;
    const days = Math.floor(endAt / 1440), rest = endAt - days * 1440;
    const endTime = `${String(Math.floor(rest / 60)).padStart(2, '0')}:${String(rest % 60).padStart(2, '0')}`;
    return { ...state, startTime: time, end: addDays(state.start, days), endTime };
}

/**
 * The picker told the days it offers, as the host has just been told them (on opening, and again for each month shown):
 * null offers every day.
 */
export function pickerOffered(state: PickerState, offered: ReadonlySet<string> | null): PickerState {
    return { ...state, offered };
}

/** The picker after one event. A first day chosen, then a last (an earlier one swaps them). */
export function pickerReduce(state: PickerState, event: PickerEvent): PickerState {
    switch (event.type) {
        case 'day':
            // A day not offered (not one of the series' days) is not chosen; the keyboard goes to it and stays.
            if (state.offered !== null && !state.offered.has(event.date)) return { ...state, focus: event.date, month: event.date.slice(0, 7) };
            if (!state.choosingEnd) return { ...state, start: event.date, end: event.date, focus: event.date, choosingEnd: true };
            return event.date < state.start
                ? { ...state, start: event.date, end: state.start, focus: event.date, choosingEnd: false, hover: null }
                : { ...state, end: event.date, focus: event.date, choosingEnd: false, hover: null };
        case 'hover':
            return { ...state, hover: event.date };
        case 'month': {
            // The keyboard goes to the same day in the month now shown (its last when shorter), so the two stay
            // together even when the focus was on a day of the month either side.
            const month = shiftMonth(state.month, event.delta);
            const lastDay = new Date(Date.UTC(parseInt(month.slice(0, 4), 10), parseInt(month.slice(5, 7), 10), 0)).getUTCDate();
            const focus = `${month}-${String(Math.min(dayOf(state.focus), lastDay)).padStart(2, '0')}`;
            return { ...state, month, focus, hover: state.choosingEnd ? focus : state.hover };
        }
        case 'allDay':
            return { ...state, allDay: event.on };
        case 'focus':
            return focused(state, event.date);
        case 'key': {
            const weekday = (new Date(state.focus + 'T00:00:00Z').getUTCDay() + 6) % 7;
            switch (event.key) {
                case 'ArrowLeft': return focused(state, addDays(state.focus, -1));
                case 'ArrowRight': return focused(state, addDays(state.focus, 1));
                case 'ArrowUp': return focused(state, addDays(state.focus, -7));
                case 'ArrowDown': return focused(state, addDays(state.focus, 7));
                case 'PageUp': return focused(state, addMonths(state.focus, -1));
                case 'PageDown': return focused(state, addMonths(state.focus, 1));
                case 'Home': return focused(state, addDays(state.focus, -weekday));
                case 'End': return focused(state, addDays(state.focus, 6 - weekday));
                case 'Enter':
                case ' ': return pickerReduce(state, { type: 'day', date: state.focus });
                default: return state;
            }
        }
        case 'time': {
            const parsed = parseTime(event.raw);
            const refusal = parsed === null || parsed === '' ? `${NOT_A_TIME} ${event.raw.trim()}` : null;
            if (event.side === 'start') return refusal ? { ...state, startRefusal: refusal } : { ...movedStart(state, parsed!), startRefusal: null };
            return refusal ? { ...state, endRefusal: refusal } : { ...state, endTime: parsed!, endRefusal: null };
        }
    }
}

/** The value the picker would give, or why it gives none. */
export function pickerResult(state: PickerState): { kind: 'value'; value: PeriodValue } | { kind: 'refused'; reason: string } {
    if (state.allDay) return { kind: 'value', value: { start: state.start, end: state.end, allDay: true } };
    const refused = state.startRefusal ?? state.endRefusal;
    if (refused !== null) return { kind: 'refused', reason: refused };
    const start = `${state.start}T${state.startTime}:00`;
    const end = `${state.end}T${state.endTime}:00`;
    if (end < start) return { kind: 'refused', reason: END_BEFORE_START };
    return { kind: 'value', value: { start, end, allDay: false } };
}

/** One day of the month the picker draws. */
export interface PickerDay {
    readonly date: string;
    readonly day: number;
    readonly inMonth: boolean;
    readonly today: boolean;
    /** The keyboard is on it. */
    readonly focused: boolean;
    /** Its place in the chosen period (the hovered one while the last day is being chosen). */
    readonly role: 'start' | 'end' | 'single' | 'inside' | null;
    /** It may be chosen: always, unless the picker offers only some days (a series' occurrences), which it marks. */
    readonly offered: boolean;
}

/** The month the picker draws: weeks from Monday, the days of the months either side filling them. */
export function pickerMonth(state: PickerState, today: string): readonly (readonly PickerDay[])[] {
    const y = parseInt(state.month.slice(0, 4), 10), m = parseInt(state.month.slice(5, 7), 10) - 1;
    const first = new Date(Date.UTC(y, m, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const end = state.choosingEnd && state.hover !== null ? state.hover : state.end;
    const [lo, hi] = end < state.start ? [end, state.start] : [state.start, end];
    const weeks: PickerDay[][] = [];
    for (let w = 0; w < 6; w++) {
        const week: PickerDay[] = [];
        for (let d = 0; d < 7; d++) {
            const date = new Date(Date.UTC(y, m, 1 - offset + w * 7 + d));
            const iso = date.toISOString().slice(0, 10);
            const role = lo === hi && iso === lo ? 'single'
                : iso === lo ? 'start' : iso === hi ? 'end' : iso > lo && iso < hi ? 'inside' : null;
            week.push({ date: iso, day: date.getUTCDate(), inMonth: date.getUTCMonth() === m, today: iso === today, focused: iso === state.focus, role: lo ? role : null, offered: state.offered === null || state.offered.has(iso) });
        }
        weeks.push(week);
        if (w >= 3 && new Date(Date.UTC(y, m, 1 - offset + (w + 1) * 7)).getUTCMonth() !== m) break;
    }
    return weeks;
}
