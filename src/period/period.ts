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

/** A date (YYYY-MM-DD) in the profile's date format; anything else unchanged. */
export function formatDate(date: string, format: string | null | undefined): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) return date;
    const [, yyyy, MM, dd] = m;
    return (format || 'yyyy-MM-dd')
        .replace(/yyyy/g, yyyy)
        .replace(/MMM/g, MONTH_SHORT[parseInt(MM, 10) - 1])
        .replace(/MM/g, MM)
        .replace(/dd/g, dd)
        .replace(/d/g, String(parseInt(dd, 10)));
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

function dayMonth(date: string): string {
    return `${parseInt(date.slice(8, 10), 10)} ${MONTH_SHORT[parseInt(date.slice(5, 7), 10) - 1]}`;
}

/**
 * The field's text. With a profile date format that names the month (MMM): "9 Nov 2026", "9-11 Nov 2026",
 * "30 Nov → 2 Dec 2026", "9 Nov, 10:00-11:00", "9 Nov, 10:00 → 11 Nov, 11:00" (the year added when it is not the
 * same at both ends). With a numeric format, each end in that format: "2026-11-09 → 2026-11-11", "2026-11-09,
 * 10:00-11:00". Times in the profile's 12 or 24 hour form.
 */
export function periodText(value: PeriodValue, profile: PeriodProfile): string {
    const { startDate, startTime, endDate, endTime } = periodParts(value);
    if (!startDate) return '';
    const t = (time: string): string => formatTime(time, profile.timeFormat);
    const named = (profile.dateFormat ?? '').includes('MMM');
    const sameDay = startDate === endDate || !endDate;
    if (!named) {
        const d = (date: string): string => formatDate(date, profile.dateFormat);
        if (value.allDay) return sameDay ? d(startDate) : `${d(startDate)} → ${d(endDate)}`;
        return sameDay ? `${d(startDate)}, ${t(startTime)}-${t(endTime)}` : `${d(startDate)}, ${t(startTime)} → ${d(endDate)}, ${t(endTime)}`;
    }
    const sy = startDate.slice(0, 4), ey = (endDate || startDate).slice(0, 4);
    const sameYear = sy === ey;
    if (value.allDay) {
        if (sameDay) return `${dayMonth(startDate)} ${sy}`;
        if (sameYear && startDate.slice(5, 7) === endDate.slice(5, 7)) {
            return `${parseInt(startDate.slice(8, 10), 10)}-${dayMonth(endDate)} ${ey}`;
        }
        return sameYear ? `${dayMonth(startDate)} → ${dayMonth(endDate)} ${ey}` : `${dayMonth(startDate)} ${sy} → ${dayMonth(endDate)} ${ey}`;
    }
    if (sameDay) return `${dayMonth(startDate)}, ${t(startTime)}-${t(endTime)}`;
    return sameYear
        ? `${dayMonth(startDate)}, ${t(startTime)} → ${dayMonth(endDate)}, ${t(endTime)}`
        : `${dayMonth(startDate)} ${sy}, ${t(startTime)} → ${dayMonth(endDate)} ${ey}, ${t(endTime)}`;
}

/** The field's accessible label: the text spelled out, never with an arrow or a bare dash. */
export function periodLabel(value: PeriodValue, profile: PeriodProfile): string {
    const text = periodText(value, profile);
    if (!text) return 'No period chosen';
    return text.replace(/ → /g, ' to ').replace(/(\d)-(\d)/g, '$1 to $2').replace(/-(\d{1,2} [A-Z])/g, ' to $1');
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
    readonly refusal: string | null;
}

export type PickerEvent =
    | { readonly type: 'day'; readonly date: string }
    | { readonly type: 'hover'; readonly date: string | null }
    | { readonly type: 'month'; readonly delta: number }
    | { readonly type: 'time'; readonly side: 'start' | 'end'; readonly raw: string }
    | { readonly type: 'allDay'; readonly on: boolean };

/** The picker opened on a value: its month, its days and times. */
export function openPicker(value: PeriodValue): PickerState {
    const { startDate, startTime, endDate, endTime } = periodParts(value);
    return {
        month: (startDate || '1970-01-01').slice(0, 7),
        start: startDate,
        end: endDate || startDate,
        startTime: startTime || '09:00',
        endTime: endTime || '10:00',
        allDay: value.allDay,
        choosingEnd: false,
        hover: null,
        refusal: null,
    };
}

function shiftMonth(month: string, delta: number): string {
    const y = parseInt(month.slice(0, 4), 10), m = parseInt(month.slice(5, 7), 10) - 1 + delta;
    const date = new Date(Date.UTC(y, m, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** The picker after one event. A first click chooses the first day, a second the last (earlier swaps them). */
export function pickerReduce(state: PickerState, event: PickerEvent): PickerState {
    switch (event.type) {
        case 'day':
            if (!state.choosingEnd) return { ...state, start: event.date, end: event.date, choosingEnd: true, refusal: null };
            return event.date < state.start
                ? { ...state, start: event.date, end: state.start, choosingEnd: false, hover: null, refusal: null }
                : { ...state, end: event.date, choosingEnd: false, hover: null, refusal: null };
        case 'hover':
            return { ...state, hover: event.date };
        case 'month':
            return { ...state, month: shiftMonth(state.month, event.delta) };
        case 'allDay':
            return { ...state, allDay: event.on, refusal: null };
        case 'time': {
            const parsed = parseTime(event.raw);
            if (parsed === null || parsed === '') return { ...state, refusal: `${NOT_A_TIME} ${event.raw.trim()}` };
            const next = event.side === 'start' ? { ...state, startTime: parsed } : { ...state, endTime: parsed };
            return { ...next, refusal: null };
        }
    }
}

/** The value the picker would give, or why it gives none. */
export function pickerResult(state: PickerState): { kind: 'value'; value: PeriodValue } | { kind: 'refused'; reason: string } {
    if (state.refusal !== null) return { kind: 'refused', reason: state.refusal };
    if (state.allDay) return { kind: 'value', value: { start: state.start, end: state.end, allDay: true } };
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
    /** Its place in the chosen period (the hovered one while the last day is being chosen). */
    readonly role: 'start' | 'end' | 'single' | 'inside' | null;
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
            week.push({ date: iso, day: date.getUTCDate(), inMonth: date.getUTCMonth() === m, today: iso === today, role: lo ? role : null });
        }
        weeks.push(week);
        if (w >= 3 && new Date(Date.UTC(y, m, 1 - offset + (w + 1) * 7)).getUTCMonth() !== m) break;
    }
    return weeks;
}
