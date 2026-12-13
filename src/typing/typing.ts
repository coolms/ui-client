/**
 * Who is typing in a conversation, without a framework: whom it has heard and when, who still shows (heard within the
 * last five seconds, never oneself), when the next one lapses, when one's own typing is sent again (at most every
 * three seconds), and the line that says it. A host feeds it the typing events it hears and the messages that arrive,
 * draws the line, and reads it again when the next one lapses; it holds no timer itself.
 */

/** How long one is shown as typing after they were last heard. */
export const TYPING_SHOWN_MS = 5000;

/** The least time between two typing signals one sends while typing. */
export const TYPING_SEND_EVERY_MS = 3000;

/** Whom a conversation has heard typing, by participant, with when each was last heard (ms). */
export interface TypingState {
    readonly heard: ReadonlyMap<string, number>;
}

/** When one's own typing was last sent (ms), or null when it has not been since the last message. */
export interface TypingSender {
    readonly lastSentAt: number | null;
}

/** The words of the typing line; each host may give its own, in its own language. */
export interface TypingWords {
    readonly one: (name: string) => string;
    readonly two: (first: string, second: string) => string;
    readonly several: string;
    /** A person shown without a name. */
    readonly someone: string;
}

export const ENGLISH_TYPING_WORDS: TypingWords = {
    one: (name) => `${name} is typing`,
    two: (first, second) => `${first} and ${second} are typing`,
    several: 'Several people are typing',
    someone: 'Someone',
};

export function createTyping(): TypingState {
    return { heard: new Map() };
}

/** A typing event was heard from a participant. */
export function heardTyping(state: TypingState, participantId: string, at: number): TypingState {
    const heard = new Map(state.heard);
    heard.delete(participantId);
    heard.set(participantId, at);
    return { heard };
}

/** A participant's message arrived, or they left: they are no longer shown as typing. */
export function stoppedTyping(state: TypingState, participantId: string): TypingState {
    if (!state.heard.has(participantId)) {
        return state;
    }
    const heard = new Map(state.heard);
    heard.delete(participantId);
    return { heard };
}

/** Who shows as typing now, in the order they were first heard of the ones still shown; never `self`. */
export function typingNow(state: TypingState, at: number, self: string | null = null): string[] {
    const shown: string[] = [];
    for (const [id, when] of state.heard) {
        if (id !== self && at - when < TYPING_SHOWN_MS) {
            shown.push(id);
        }
    }
    return shown;
}

/** In how many ms the next one shown lapses, for the host to read again then; null when no one is shown. */
export function nextLapse(state: TypingState, at: number, self: string | null = null): number | null {
    let soonest: number | null = null;
    for (const [id, when] of state.heard) {
        const left = TYPING_SHOWN_MS - (at - when);
        if (id !== self && left > 0 && (soonest === null || left < soonest)) {
            soonest = left;
        }
    }
    return soonest;
}

/** The line for those typing, by their names (null for one shown without a name); null when no one is. */
export function typingLine(names: ReadonlyArray<string | null>, words: TypingWords = ENGLISH_TYPING_WORDS): string | null {
    const shown = names.map((name) => (name !== null && name.trim() !== '' ? name : words.someone));
    if (shown.length === 0) {
        return null;
    }
    if (shown.length === 1) {
        return words.one(shown[0]);
    }
    if (shown.length === 2) {
        return words.two(shown[0], shown[1]);
    }
    return words.several;
}

export function createSender(): TypingSender {
    return { lastSentAt: null };
}

/** Whether a keystroke now sends one's typing: the first since a message, or three seconds after the last one sent. */
export function shouldSendTyping(sender: TypingSender, at: number): boolean {
    return sender.lastSentAt === null || at - sender.lastSentAt >= TYPING_SEND_EVERY_MS;
}

/** One's typing was sent. */
export function sentTyping(sender: TypingSender, at: number): TypingSender {
    return { lastSentAt: at };
}

/** One's message was sent: the next keystroke signals typing again at once. */
export function messageSent(sender: TypingSender): TypingSender {
    return sender.lastSentAt === null ? sender : { lastSentAt: null };
}
