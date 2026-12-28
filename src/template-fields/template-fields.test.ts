import { describe, expect, it } from 'vitest';
import { findEntries, groupEntries } from '../side-panel/side-panel.js';
import { isTemplateFile, templateFieldEntries, templateFieldsUrl } from './template-fields.js';

const ANSWER = {
    groups: [
        {
            id: 'used', label: 'In this template', fields: [
                { insert: '{var:customer}', name: 'customer', label: 'Customer', kind: 'text' },
                { insert: '{var:order.total}', name: 'order.total', label: 'Total', kind: 'text' },
                { insert: '{var:lines}', name: 'lines', label: 'Lines', kind: 'list' },
            ],
        },
        {
            id: 'document', label: 'The document', fields: [
                { insert: '{var:metadata.generatedAt date:`d.m.Y`}', name: 'metadata.generatedAt', label: 'Date', kind: 'date' },
                { insert: '{var:customer}', name: 'customer', label: 'Customer', kind: 'text' },
            ],
        },
    ],
};

describe('the fields of a template', () => {
    it('are the answer in its order, under its headings, a list left out', () => {
        const entries = templateFieldEntries(ANSWER);
        expect(entries.map((one) => [one.group, one.name, one.says])).toEqual([
            ['In this template', 'Customer', 'customer'],
            ['In this template', 'Total', 'order.total'],
            ['The document', 'Date', 'metadata.generatedAt'],
            ['The document', 'Customer', 'customer'],
        ]);
        expect(groupEntries(entries).map(({ group, entries: members }) => [group, members.length])).toEqual([['In this template', 2], ['The document', 2]]);
    });

    it('are put in exactly as the server writes them, backticks and spaces too', () => {
        const date = templateFieldEntries(ANSWER).find((one) => one.kind === 'date');
        expect(date?.insert).toBe('{var:metadata.generatedAt date:`d.m.Y`}');
        expect(date?.hint).toBe(date?.insert);
    });

    it('have an id each, also a name that stands in two groups', () => {
        const ids = templateFieldEntries(ANSWER).map((one) => one.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('are found by what a person calls them and by the name the template is written with', () => {
        const entries = templateFieldEntries(ANSWER);
        expect(findEntries(entries, 'tot').map((one) => one.insert)).toEqual(['{var:order.total}']);
        expect(findEntries(entries, 'order').map((one) => one.insert)).toEqual(['{var:order.total}']);
    });

    it('say the name once where the label is the name, and the name where there is no label', () => {
        const [same, bare] = templateFieldEntries({ groups: [{ id: 'used', label: '', fields: [
            { insert: '{var:city}', name: 'city', label: 'city', kind: 'text' }, { insert: '{var:zip}', name: 'zip', kind: 'text' },
        ] }] });
        expect([same?.name, same?.says, same?.group]).toEqual(['city', undefined, undefined]);
        expect([bare?.name, bare?.says]).toEqual(['zip', undefined]);
    });

    it('are none where the answer is not one', () => {
        for (const odd of [null, undefined, 'groups', [], { groups: null }, { groups: [null, 5, { fields: 'x' }, { fields: [null, {}, { insert: '{var:a}', kind: 'picture' }] }] }]) {
            expect(templateFieldEntries(odd)).toEqual([]);
        }
    });

    it('are asked of a template of a text or of a workbook, by the id of its file', () => {
        expect(['/docs/Offer.dotx', '/docs/PRICES.XLTX'].map(isTemplateFile)).toEqual([true, true]);
        expect(['/docs/Offer.docx', '/docs/a.dotx/b.xlsx', '', null, undefined].map(isTemplateFile)).toEqual([false, false, false, false, false]);
        expect(templateFieldsUrl('0197 a/b')).toBe('/api/v1/document/templates/0197%20a%2Fb/data');
    });
});
