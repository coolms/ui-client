/**
 * The fields of a template, without a framework: what a person who writes a template may put into it by a press (the
 * customer, the order, its total), read from the server's answer into entries of an editor's side panel. The text editor
 * and the spreadsheet show the same fields in the same words; each puts the one picked where its cursor is.
 */
import type { SidePanelEntry } from '../side-panel/side-panel.js';

/** What stands in a field once the document is made. A list has no text of its own, so it is not offered. */
export type TemplateFieldKind = 'text' | 'date';

/** A field as the side panel shows it. */
export interface TemplateFieldEntry extends SidePanelEntry {
    readonly kind: TemplateFieldKind;
    /** What is put into the template, as it is written: it may hold spaces and backticks, so it goes in as one piece. */
    readonly insert: string;
}

/** Files whose fields are offered: templates of a text and of a workbook. */
const TEMPLATE_FILE = /\.(dotx|xltx)$/i;

/** Whether this file is a template whose fields can be asked for. */
export function isTemplateFile(path: string | null | undefined): boolean {
    return TEMPLATE_FILE.test(path ?? '');
}

/** Where the fields of a template are read; `id` is the id of its file. */
export function templateFieldsUrl(id: string, apiBase = '/api/v1'): string {
    return `${apiBase}/document/templates/${encodeURIComponent(id)}/data`;
}

/**
 * The fields of the answer in its own order, each under its group's heading. The name is what a person calls the field;
 * the line under it is the name the template is written with, which tells two fields of one label apart. What is not
 * understood is left out: a field nobody can read is not offered.
 */
export function templateFieldEntries(answer: unknown): readonly TemplateFieldEntry[] {
    return listOf(answer, 'groups').flatMap((group, at) => {
        const heading = textOf(group, 'label');
        return listOf(group, 'fields').flatMap((field): TemplateFieldEntry[] => {
            const insert = textOf(field, 'insert'), name = textOf(field, 'name'), kind = textOf(field, 'kind');
            if (insert === '' || (kind !== 'text' && kind !== 'date')) return [];
            const label = textOf(field, 'label') || name || insert;
            return [{
                // One name may stand in two groups, and a press has to know which entry it was.
                id: `${textOf(group, 'id') || String(at)}:${insert}`,
                name: label,
                ...(name === '' || name === label ? {} : { says: name }),
                hint: insert,
                ...(heading === '' ? {} : { group: heading }),
                kind,
                insert,
            }];
        });
    });
}

function listOf(from: unknown, name: string): readonly unknown[] {
    const value = valueOf(from, name);
    return Array.isArray(value) ? value : [];
}

function textOf(from: unknown, name: string): string {
    const value = valueOf(from, name);
    return typeof value === 'string' ? value : '';
}

function valueOf(from: unknown, name: string): unknown {
    return typeof from === 'object' && from !== null ? (from as Readonly<Record<string, unknown>>)[name] : undefined;
}
