/**
 * What an editor can do, each thing declared once: its name, its picture, its keys, when it can be done and what it
 * does. The tools of a toolbar and the entries of a context menu are drawn from the same declaration, so the two never
 * say different things of one action. No DOM and no framework: `On` is whatever the editor acts on (its selection, the
 * cell a menu was opened at).
 */

/** One action of an editor. */
export interface EditorAction<On> {
    readonly id: string;
    /** What it does, in words; a function where the words depend on what is selected ("Delete rows 3 to 5"). */
    readonly label: string | ((on: On) => string);
    /** The name of its picture; a function where the picture says what is there now (a filter that is set). */
    readonly icon: string | ((on: On) => string);
    /** What a tool says when the pointer rests on it, where the name alone does not say enough: "Merge B2:C3". */
    readonly hint?: string | ((on: On) => string);
    /** The keys that do the same, joined by "+". `Mod` is Ctrl, and Cmd on a Mac: "Mod+Shift+V". */
    readonly keys?: string;
    /** Whether it can be done now: true, false, or the sentence that says why not. Left out, it always can. */
    readonly can?: (on: On) => boolean | string;
    /** Whether it is on now, for an action that is switched (Bold). Left out, it is not a switch. */
    readonly isOn?: (on: On) => boolean;
    /** It deletes something that is stored, a version or a file: what the undo of the editor does not bring back. */
    readonly danger?: boolean;
    /**
     * What it is done with, for an action that asks which one (a number format, a sheet to show): a field in the toolbar,
     * a submenu in a menu. With none to choose from it cannot be done.
     */
    readonly choices?: (on: On) => readonly ActionChoice[];
    /** What it does to the content. `choice` is the id of the one chosen; an action without choices gets none. */
    readonly command: (on: On, choice?: string) => void;
}

/** One of the things an action can be done with. */
export interface ActionChoice {
    readonly id: string;
    readonly label: string;
    readonly icon?: string;
    /** Whether it is the one in force now. Left out by all of them, the choices are commands and not one of several. */
    readonly on?: boolean;
}

/** The actions of an editor by their ids. */
export type EditorActions<On> = ReadonlyMap<string, EditorAction<On>>;

/** An action as it stands now, for a tool or an entry to be drawn from. */
export interface ActionNow {
    readonly id: string;
    readonly label: string;
    readonly icon: string;
    readonly hint?: string;
    /** The keys as a person reads them. */
    readonly shortcut?: string;
    readonly disabled: boolean;
    /** Why it is disabled, when the action says so. */
    readonly refusal?: string;
    readonly on?: boolean;
    readonly danger?: boolean;
    /** The choices of an action that asks which one; the id of each is what `runAction` takes. */
    readonly children?: readonly ChoiceNow[];
}

/** One choice, for an entry of a submenu or a field to be drawn from. */
export interface ChoiceNow {
    /** What `runAction` takes: the action with this choice (`choiceId`). */
    readonly id: string;
    /** The choice alone, as the action has it. */
    readonly choice: string;
    readonly label: string;
    readonly icon?: string;
    readonly on?: boolean;
    readonly disabled: boolean;
}

/** A line between two groups of a menu. */
export interface MenuDivider {
    readonly id: string;
    readonly divider: true;
}

/** Stands between the id of an action and that of a choice; no action has it in its own. */
const CHOICE = ':';

/** The id of an action with one of its choices, for `runAction`. */
export function choiceId(action: string, choice: string): string {
    return action + CHOICE + choice;
}

/**
 * The actions by their ids. Two of one id, or two on the same keys, are a mistake of the editor and thrown: the second
 * would be a second description of an action, or a key press that does two things.
 */
export function declareActions<On>(actions: readonly EditorAction<On>[]): EditorActions<On> {
    const byId = new Map<string, EditorAction<On>>(), byKeys = new Map<string, string>();
    for (const action of actions) {
        if (action.id.includes(CHOICE)) throw new Error(`The action "${action.id}" has "${CHOICE}" in its id.`);
        if (byId.has(action.id)) throw new Error(`The action "${action.id}" is declared twice.`);
        byId.set(action.id, action);
        if (action.keys === undefined) continue;
        for (const keys of pressed(action.keys)) {
            const other = byKeys.get(keys);
            if (other !== undefined) throw new Error(`"${other}" and "${action.id}" have the same keys, ${action.keys}.`);
            byKeys.set(keys, action.id);
        }
    }
    return byId;
}

/** The action of this id; one nobody declared is a mistake of the editor and thrown. */
export function actionOf<On>(actions: EditorActions<On>, id: string): EditorAction<On> {
    const action = actions.get(id);
    if (action === undefined) throw new Error(`No action "${id}" is declared.`);
    return action;
}

/** How the action stands now. */
export function actionNow<On>(action: EditorAction<On>, on: On, mac = false): ActionNow {
    const can = action.can?.(on) ?? true, choices = action.choices?.(on), disabled = can !== true || choices?.length === 0;
    return {
        id: action.id,
        label: said(action.label, on),
        icon: said(action.icon, on),
        disabled,
        ...(action.hint === undefined ? {} : { hint: said(action.hint, on) }),
        ...(action.keys === undefined ? {} : { shortcut: keysShown(action.keys, mac) }),
        ...(typeof can === 'string' && can !== '' ? { refusal: can } : {}),
        ...(action.isOn === undefined ? {} : { on: action.isOn(on) }),
        ...(action.danger === true ? { danger: true } : {}),
        ...(choices === undefined || choices.length === 0 ? {} : {
            children: choices.map(({ id, ...choice }) => ({ ...choice, id: choiceId(action.id, id), choice: id, disabled })),
        }),
    };
}

/**
 * The entries of a menu: its groups of ids in order, a line between two of them. An action that cannot be done now
 * keeps its place and is drawn disabled, so an entry is always found where it was. An empty group leaves no line.
 */
export function menuOf<On>(
    actions: EditorActions<On>, groups: readonly (readonly string[])[], on: On, mac = false,
): readonly (ActionNow | MenuDivider)[] {
    return groups.filter(ids => ids.length > 0).flatMap((ids, at) => [
        ...(at === 0 ? [] : [{ id: `line-${at}`, divider: true } as const]),
        ...ids.map(id => actionNow(actionOf(actions, id), on, mac)),
    ]);
}

/**
 * Does it, if it can be done now; says whether it did. A menu may have been open while what it stands on changed, so a
 * choice has to be offered still. An action that asks which one is not done without a choice.
 */
export function runAction<On>(actions: EditorActions<On>, id: string, on: On): boolean {
    const at = id.indexOf(CHOICE), action = actionOf(actions, at < 0 ? id : id.slice(0, at));
    if ((action.can?.(on) ?? true) !== true) return false;
    const choice = at < 0 ? undefined : id.slice(at + CHOICE.length);
    if ((action.choices !== undefined || choice !== undefined) && action.choices?.(on).some(one => one.id === choice) !== true) return false;
    action.command(on, choice);
    return true;
}

/** The keys as a person reads them: "Ctrl+Shift+V", and "Cmd+Shift+V" on a Mac. */
export function keysShown(keys: string, mac = false): string {
    return keys.split('+').map(key => (key === 'Mod' ? (mac ? 'Cmd' : 'Ctrl') : key)).join('+');
}

function said<On>(words: string | ((on: On) => string), on: On): string {
    return typeof words === 'string' ? words : words(on);
}

/**
 * What is pressed for these keys, in one spelling whatever order and case they are written in: `Mod` is Ctrl on one
 * computer and Cmd on another, so it is the same press as either of them.
 */
function pressed(keys: string): ReadonlySet<string> {
    const each = keys.toLowerCase().split('+');
    return new Set(['ctrl', 'cmd'].map(mod => each.map(key => (key === 'mod' ? mod : key)).sort().join('+')));
}
