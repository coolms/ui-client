import {
    createSender,
    createTyping,
    ENGLISH_TYPING_WORDS,
    heardTyping,
    messageSent,
    nextLapse,
    sentTyping,
    shouldSendTyping,
    stoppedTyping,
    TYPING_SEND_EVERY_MS,
    TYPING_SHOWN_MS,
    typingLine,
    typingNow,
} from './typing.js';

describe('typing: who shows', () => {
    it('shows whom it heard within five seconds, and no longer after', () => {
        const s = heardTyping(createTyping(), 'anna', 1000);
        expect(typingNow(s, 1000 + TYPING_SHOWN_MS - 1)).toEqual(['anna']);
        expect(typingNow(s, 1000 + TYPING_SHOWN_MS)).toEqual([]);
    });

    it('never shows oneself', () => {
        const s = heardTyping(heardTyping(createTyping(), 'me', 0), 'anna', 0);
        expect(typingNow(s, 10, 'me')).toEqual(['anna']);
    });

    it('stops showing one whose message arrived', () => {
        const s = heardTyping(heardTyping(createTyping(), 'anna', 0), 'boris', 0);
        expect(typingNow(stoppedTyping(s, 'anna'), 10)).toEqual(['boris']);
        expect(stoppedTyping(s, 'nobody')).toBe(s);
    });

    it('keeps each heard again for five seconds from the last time', () => {
        let s = heardTyping(createTyping(), 'anna', 0);
        s = heardTyping(s, 'anna', 4000);
        expect(typingNow(s, 8000)).toEqual(['anna']);
        expect(typingNow(s, 9000)).toEqual([]);
    });

    it('says when the next one lapses, for the host to read again then', () => {
        let s = heardTyping(createTyping(), 'anna', 0);
        s = heardTyping(s, 'boris', 2000);
        expect(nextLapse(s, 1000)).toBe(TYPING_SHOWN_MS - 1000);
        expect(nextLapse(s, 6000)).toBe(1000);
        expect(nextLapse(s, 7000)).toBeNull();
        expect(nextLapse(heardTyping(createTyping(), 'me', 0), 0, 'me')).toBeNull();
    });
});

describe('typing: the line', () => {
    it('names one, two, and says several for three or more', () => {
        expect(typingLine([])).toBeNull();
        expect(typingLine(['Anna'])).toBe('Anna is typing');
        expect(typingLine(['Anna', 'Boris'])).toBe('Anna and Boris are typing');
        expect(typingLine(['Anna', 'Boris', 'Clara'])).toBe('Several people are typing');
    });

    it('says Someone for a person shown without a name', () => {
        expect(typingLine([null])).toBe('Someone is typing');
        expect(typingLine(['Anna', '  '])).toBe('Anna and Someone are typing');
    });

    it('takes a host\'s own words', () => {
        const words = { ...ENGLISH_TYPING_WORDS, one: (name: string) => `${name} schreibt` };
        expect(typingLine(['Anna'], words)).toBe('Anna schreibt');
    });
});

describe('typing: sending one\'s own', () => {
    it('sends at the first keystroke, then at most every three seconds', () => {
        let s = createSender();
        expect(shouldSendTyping(s, 0)).toBe(true);
        s = sentTyping(s, 0);
        expect(shouldSendTyping(s, TYPING_SEND_EVERY_MS - 1)).toBe(false);
        expect(shouldSendTyping(s, TYPING_SEND_EVERY_MS)).toBe(true);
    });

    it('sends again at once after a message was sent', () => {
        const s = messageSent(sentTyping(createSender(), 1000));
        expect(shouldSendTyping(s, 1001)).toBe(true);
        const fresh = createSender();
        expect(messageSent(fresh)).toBe(fresh);
    });
});
