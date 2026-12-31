# @coolms/ui-client

The shared cores of the CoolMS UI kits, without a framework. A core holds a component's state, its rules and its
keyboard; the Angular kit (`@coolms/ui-angular`) and the React kit draw it. Nothing here touches the page, so a core
runs and is tested in Node. Almost every operation is a pure function from one state to the next; the sign-in session
is the exception, an object that keeps its own state.

## What is in it

Each core lies in a folder of its own under `src`, and a comment in it says what it decides and what it leaves to the
host.

| Controls | |
|---|---|
| `dual-listbox` | Items available on one side, those chosen on the other. Described below. |
| `tabs` | Which tab is shown, which one the keyboard is on. Described below. |
| `split-button` | One action that works with one press, and a menu of the further ones. |
| `period` | A field for when something happens, its picker, and how dates and times are written. |
| `list-selection` | Which actions of a list answer the rows selected. |
| `person` | A person's initials, for an avatar without a picture. |

| Messages | |
|---|---|
| `composer` | What a key in the field does, whether Send is offered, how many rows the field takes. Described below. |
| `short-field` | The formatting a short text offers, what turns into formatting as one types, and where the tools stand. |
| `drafts` | Each conversation's unsent text. |
| `quote` | Which words of a message a selection quotes, and what the quote shows. |
| `paste` | The files a paste carries. |
| `typing` | Who is typing, and the line that says it. |
| `links` | Where a link may lead, and how a long address is shown. |

| Files and editors | |
|---|---|
| `create-file` | A new file in a folder: its kind, format and name. |
| `playback` | Playing a file from a URL that expires. Described below. |
| `editor-shell` | What every editor page shares: opening, saving, leaving. |
| `editor-actions` | What an editor can do, declared once for its toolbar and its menu. |
| `toolbar-row` | How many tools fit one row; the rest go into a menu. |
| `side-panel` | The panel beside the page: its entries, search and width. |
| `template-fields` | The fields a template may use, as entries of that panel. |
| `zoom` | The zoom of a page or a picture: steps, pinch, pan. |

| Signing in | |
|---|---|
| `session` | A sign-in kept alive: its tokens renewed, one session for each server. |

`@coolms/ui-client/list-cases` is an entry for tests: what Enter does in a list, case by case, for every field built
on `short-field`.

## Install

```sh
npm install @coolms/ui-client
```

ES modules with their type declarations; no runtime dependencies.

This is an alpha: there is no stable version yet, so npm points `latest` at the newest alpha and a plain install takes
it. A stable version will move `latest`.

## The dual listbox

```ts
import { createDualListbox, chosenIds, moveSelected, pick, setSearch, visible } from '@coolms/ui-client';

let state = createDualListbox(
    [
        { id: 'users', label: 'Users', description: 'Signs in to Workspace.' },
        { id: 'content', label: 'Content', description: 'Writes and publishes pages.' },
        { id: 'admin', label: 'Administrators', fixed: true },
    ],
    ['users'],
);

state = setSearch(state, 'available', 'pages');      // the available side shows Content alone
state = pick(state, 'available', 'content');          // Content selected
const step = moveSelected(state, 'available');        // Content to the chosen side
state = step.state;

visible(state, 'chosen');   // Users, Content
chosenIds(state);           // ['users', 'content'], in the items' order
step.event;                 // { moved: ['content'], to: 'chosen' }: say it to a screen reader in your words
```

### Items

| Field | |
|---|---|
| `id` | Stable, unique. |
| `label` | What a person reads. |
| `description` | A line under the label (optional). |
| `fixed` | Shown, but never selected or moved (optional). |

Both sides keep the items' order. A search matches every word of it in the label or the description, case and accents
aside.

### Operations

| Function | |
|---|---|
| `createDualListbox(items, chosenIds)` | The state; ids naming no item are left out. |
| `visible(state, side)` | What a side shows: its own items that answer its search. |
| `setSearch(state, side, text)` | A side's search; its selection keeps only what is still shown. |
| `pick(state, side, id, { range?, toggle? })` | A click: the item alone, added or taken away (toggle), or the anchor's range to it (range). |
| `selectAll(state, side)` | Every item a side shows (Ctrl+A). |
| `moveSelected(state, from)` | The move buttons: the selection to the other side, where it arrives selected. |
| `moveAll(state, from)` | Everything a side shows. |
| `moveOne(state, from, id)` | A double-click: that item alone. |
| `key(state, side, { key, shift?, mod? })` | A key on a side's list; `handled: false` leaves it to the page. |
| `chosenIds(state)` | The value a form keeps. |

A move returns `{ state, event }`; the event names the ids moved, in the items' order, and the side they went to, or
is `null` when nothing moved.

### Keyboard

| Key | On a side's list |
|---|---|
| ArrowUp, ArrowDown | The keyboard place, one item; with Shift, the selection grows with it. |
| Home, End | The first or the last item; with Shift, the range to it. |
| Space | The item under the keyboard selected or not. |
| Enter | The selection, or the item under the keyboard, to the other side. |
| Delete, Backspace | On the chosen side, as Enter: back to the available side. |
| Ctrl+A (Cmd+A) | Every item shown selected. |

A wrapper draws each side as a `listbox` with `aria-multiselectable`, each item an `option` with `aria-selected`, and
points `aria-activedescendant` at the side's `active` item.

## Tabs

```ts
import { createTabs, selectTab, tabIds, tabKey } from '@coolms/ui-client';

let tabs = createTabs([{ id: 'profile', label: 'Profile' }, { id: 'groups', label: 'Groups' }], 'profile');
tabs = tabKey(tabs, 'ArrowRight').state;   // the keyboard on Groups; Profile still shown
tabs = tabKey(tabs, 'Enter').state;        // Groups shown
tabIds('user', 'groups');              // { tab: 'user-tab-groups', panel: 'user-panel-groups' }
```

| Function | |
|---|---|
| `createTabs(tabs, selected?, { followFocus? })` | The state: the tab given, or the first enabled one, shown. |
| `selectTab(state, id)` | A click: the tab shown, the keyboard on it; a disabled tab is not chosen. |
| `setTabs(state, tabs)` | New tabs: the shown tab kept while it is still there. |
| `tabKey(state, key, orientation?)` | ArrowRight and ArrowLeft (Down and Up when vertical) round the ends, past disabled tabs; Home and End; Enter and Space show the tab. With `followFocus`, a move shows the tab too. |
| `tabIds(prefix, id)` | The ids that tie a tab to its panel, for `aria-controls` and `aria-labelledby`. |

A wrapper draws the list as a `tablist` of `tab`s (`aria-selected`, a roving `tabindex`) and each panel as a
`tabpanel`. How tall the panels stand is the wrapper's drawing.

## The composer

```ts
import { canSend, composerKey, composerRows } from '@coolms/ui-client';

composerKey({ key: 'Enter', shift: false, isComposing: false });   // 'send'
composerKey({ key: 'Enter', shift: true });                        // 'newline'
composerKey({ key: 'Enter' }, true, { within: 'list' });           // 'newline': the next item
canSend({ text: '  ', attachments: 1 });                           // true
composerRows({ contentHeight: field.scrollHeight, lineHeight: 20, padding: 16 });   // { rows: 3, scrolls: false }
```

| Function | |
|---|---|
| `composerKey(input, enterSends?, field?)` | What a key in the field does: `send`, `newline` or `ignore`. In a chat composer (`enterSends`, the default) Enter and Ctrl/Cmd+Enter send, Shift+Enter and Alt+Enter start a new line. In a reply box Enter starts a new line and only Ctrl/Cmd+Enter sends. In a list or a block of code (`field.within`) Enter is the text's own: the next item, or the next line. Under a finger (`field.touch`) Enter is always a new line and the button alone sends. A key while an input method is composing is always `ignore`. |
| `canSend({ text, attachments?, sending?, holding? })` | Whether Send is offered: text other than spaces, or a file; never while a send is in flight or a file is uploading or failed. |
| `composerRows({ contentHeight, lineHeight, padding?, min?, max? })` | The rows the field takes for what is written, from its measured height (wrapped lines count), between `min` (1) and `max` (5, `COMPOSER_MAX_ROWS`); `scrolls` past `max`; under a pixel over is rounding. |

The wrapper measures the field (its content height with the field at one row) and passes the composing key a browser
reports as keyCode 229 as `isComposing`. It sends, and shows Send while `canSend` holds where a phone's composer hides
it otherwise.

## Playback

```ts
import { afterMediaError, createPlayback, renewed, renewIn, resumeAt, resumed } from '@coolms/ui-client';

let state = createPlayback(answer);         // { shownAs, mimeType, playUrl, playUrlExpiresAt } from the server
const wait = renewIn(state, Date.now());    // ms until a new URL is asked for, or null
afterMediaError(state, Date.now());         // 'renew' or 'give-up'
state = renewed(state, next, { time: media.currentTime, playing: !media.paused }, Date.now());
resumeAt(state, media.duration);            // on loadedmetadata: { time, playing }; then resumed(state)
```

| Function | |
|---|---|
| `plays(answer)` | Whether the answer plays: shown as `video` or `audio`, with a URL. |
| `createPlayback(answer)` | The state for an answer; `failed` when it does not play. |
| `renewIn(state, now, lead?)` | How long until a new URL is asked for: `lead` (a minute, `PLAY_RENEW_LEAD_MS`) before the URL in use expires, 0 when that is past, null when there is nothing to renew. |
| `afterMediaError(state, now, window?)` | What a media error leads to: `renew`, or `give-up` when a new URL came within `window` (ten seconds, `PLAY_ERROR_WINDOW_MS`) before it or the state has failed. |
| `renewed(state, answer, at, now)` | A new answer arrived, asked for while the element was at `at`: it is the source from now on and playing resumes there; an answer that no longer plays fails. |
| `gaveUp(state)` | Playing has given up (a renewal refused, a type the element cannot play): the host offers the file. |
| `resumeAt(state, duration)` / `resumed(state)` | Where to resume once the new URL's metadata has loaded (the time within the duration, and whether to play), and that it has been. |

The host asks the server for the answer, and again when `renewIn` comes due or a media error says `renew`; it sets the
media element's source, holds the timer, and offers the file as a download once the state has failed.

## License

MIT
