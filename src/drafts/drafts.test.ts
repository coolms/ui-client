import { changeDraft, createDrafts, draftKey, draftOf, forgetDraft, forgetDraftIfStill, keepDraft, type DraftRules } from './drafts.js';

interface Draft {
    readonly text: string;
    readonly files: readonly string[];
}
const RULES: DraftRules<Draft> = {
    empty: { text: '', files: [] },
    isEmpty: (d) => d.text.trim() === '' && d.files.length === 0,
};

describe('drafts: each composer keeps its own', () => {
    it('keys a conversation\'s composer and a thread\'s composer apart', () => {
        expect(draftKey('a')).toBe('c:a');
        expect(draftKey('a', 'm1')).toBe('c:a/t:m1');
        expect(draftKey('a', null)).toBe('c:a');
    });

    it('keeps the draft of the one left and gives the one opened its own, or an empty one', () => {
        let s = keepDraft(createDrafts<Draft>(), 'c:a', { text: 'for Anna', files: [] }, RULES);
        expect(draftOf(s, 'c:b', RULES)).toBe(RULES.empty);
        s = keepDraft(s, 'c:b', { text: 'for Boris', files: [] }, RULES);
        expect(draftOf(s, 'c:a', RULES).text).toBe('for Anna');
        expect(draftOf(s, 'c:b', RULES).text).toBe('for Boris');
        expect(draftOf(s, null, RULES)).toBe(RULES.empty);
    });

    it('does not keep a draft with nothing in it, and forgets one emptied', () => {
        const none = createDrafts<Draft>();
        expect(keepDraft(none, 'c:a', { text: '  ', files: [] }, RULES)).toBe(none);
        const kept = keepDraft(none, 'c:a', { text: 'x', files: [] }, RULES);
        expect(keepDraft(kept, 'c:a', { text: '', files: [] }, RULES).byKey.has('c:a')).toBe(false);
    });
});

describe('drafts: a send', () => {
    it('forgets the draft only while it is still what was sent', () => {
        const sent: Draft = { text: 'Hello', files: [] };
        let s = keepDraft(createDrafts<Draft>(), 'c:a', sent, RULES);
        expect(forgetDraftIfStill(s, 'c:a', (kept) => kept.text === sent.text).byKey.has('c:a')).toBe(false);
        s = keepDraft(s, 'c:a', { text: 'Hello again', files: [] }, RULES);
        expect(draftOf(forgetDraftIfStill(s, 'c:a', (kept) => kept.text === sent.text), 'c:a', RULES).text).toBe('Hello again');
        expect(forgetDraftIfStill(s, 'c:none', () => true)).toBe(s);
    });
});

describe('drafts: a file that finishes after its conversation was left', () => {
    it('goes into that conversation\'s draft, kept or empty', () => {
        let s = changeDraft(createDrafts<Draft>(), 'c:a', (d) => ({ ...d, files: [...d.files, 'brief.pdf'] }), RULES);
        expect(draftOf(s, 'c:a', RULES).files).toEqual(['brief.pdf']);
        s = changeDraft(s, 'c:a', (d) => ({ ...d, files: [...d.files, 'shot.png'] }), RULES);
        expect(draftOf(s, 'c:a', RULES).files).toEqual(['brief.pdf', 'shot.png']);
    });
});

describe('drafts: a conversation left or deleted', () => {
    it('forgets its draft, whatever it holds', () => {
        const s = keepDraft(createDrafts<Draft>(), 'c:a', { text: 'x', files: ['f'] }, RULES);
        expect(forgetDraft(s, 'c:a').byKey.has('c:a')).toBe(false);
        expect(forgetDraft(s, 'c:none')).toBe(s);
    });
});
