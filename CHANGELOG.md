# Changelog

## Unreleased

- **The README names every core**: it spoke of two. The description of the package follows. No code changes.

## 0.1.0-alpha.39 (2026-12-31)

- **What Enter does in a list, case by case** (`@coolms/ui-client/list-cases`, for tests): the next item, a new one before, after or
  inside another, the end of the list, a list parted in two, and the numbers that follow. The fields built on `short-field`, the web's and
  a phone's, are each run against this one table.

## 0.1.0-alpha.38 (2026-12-30)

- **What Enter does depends on where the cursor is** (`composer`): `composerKey` takes `within`, a list or a block of code, where
  Enter is the text's own (the next item, the end of the list, a new line of code); anywhere else it sends, or is a new line in a
  reply. Ctrl/Cmd+Enter sends and Shift+Enter is a new line everywhere; under a finger nothing changes. **Type change**:
  `ComposerFieldNow` has `within` in place of `barOpen`, since whether a formatting bar is open changes nothing any more.

## 0.1.0-alpha.37 (2026-12-30)

- **A date without its year** (`period`): `formatDayMonth` writes the day and the month in the order and with the signs of the
  person's date format, `formatListDate` a date as a list says it, with the year only when it is not this one, and
  `shortMonthNames` gives the names of the months in a language.
- **The fields of a template** (`template-fields`): `templateFieldEntries` turns the server's answer on what a template may use
  into entries of an editor's side panel, each under its heading, with the name a person knows and the text that is put in.
  `isTemplateFile` says of which files they are asked, `templateFieldsUrl` where.
- **The short field** (`short-field`), for a chat message, a quick reply and a comment: `SHORT_TOOLS` is its formatting in order,
  `typedFormat` what turns into formatting as one types (one asterisk on each side is bold, a hyphen and a space begin a
  list), `shortFieldShown` where the tools stand: over the selected words or in a bar on a wide field, in a row at the keyboard
  on a narrow or touched one.
- **Enter while the formatting bar is open, and on a phone** (`composer`): `composerKey` takes how the field stands, and answers a
  new line in both, so that a list can be written; without it, it answers as before.

## 0.1.0-alpha.36 (2026-12-28)

- **An action of an editor is declared once** (`editor-actions`): its name, picture, keys, when it can be done and the `command`
  it runs on the content. `actionNow` is what a tool of the toolbar is drawn from and `menuOf` the entries of a context menu, both from that
  one declaration; two actions of one id or on the same keys are refused. An action that asks which one (a number format)
  names its choices, for a field in the toolbar and a submenu in the menu. Name, picture and hint may
  depend on what is selected.
- **The editors page says that a file cannot be read** (`editor-shell`): `coolms.editor.unreadable` with the file's `path` and
  the server's `reason`, or null. It is sent once, at the opening, so a host with a viewer of its own can show the file there.

## 0.1.0-alpha.35 (2026-12-28)

- **The tools of a toolbar row leave it in the order its editor says** (`toolbar-row`): `stayingEntries` lets whole groups go
  to the "..." menu, the rare ones first, wherever they stand in the row; without an order it cuts from the end, as
  `fittingEntries` does. `tabInUse` says which tab over the row is shown when tabs come and go with what is selected.

## 0.1.0-alpha.34 (2026-12-27)

- **One side panel for every editor** (`side-panel`): what an editor offers beside its page (styles, functions, tools) as
  tiles, as a list or as icons only. `readSidePanel` opens it as the person left it, `findEntries` answers a search with
  the likeliest first, `groupEntries` puts headings over the entries, `entryByKey` and `widthByKey` move among them and
  move its edge, and `standsBeside`, `shownWidth` and `shownMode` say when it gives way to the page or becomes a sheet.
- **The editors page's address names a file somebody shared** (`editor-shell`): `EditorAddress` has `space`, whose one
  value is `SHARED_WITH_ME`, and the path is then the file's id. Another space, or no id in it, names no file. An address
  without `space` is written and read as before.
- **A date keeps the name of its month whole** (`period`): `formatDate` looked for its tokens in the month name it had
  just put in, so a French "31 déc. 2026" came out as "31 31éc. 2026". English names were never touched.

## 0.1.0-alpha.33 (2026-12-23)

- **A change made while a save runs is not counted as saved** (`editor-shell`): `changed()` during a save is remembered,
  and `saved()` then takes the new version but stays in editing, unsaved, and does not close. An editor calls
  `changed()` for each change, also while it saves.

## 0.1.0-alpha.32 (2026-12-22)

- **One rule for where a link may lead** (`links`): `linkMayLead` says whether a link may lead to an address (`http`,
  `https`, `mailto`, `tel`, and those with no scheme), `linkScheme` which scheme it has, and `wholeLink` gives a whole
  address as the browser opens it. The twin of coolms/core's `LinkSchemes`, with the same cases in its tests.

## 0.1.0-alpha.31 (2026-12-22)

- **One toolbar row for every editor** (`toolbar-row`): `fittingEntries` says how many of a row's entries, in
  order, fit its width beside a "..." button, cut at the end of a group. Moved here from @coolms/editor-client, which
  keeps exporting it, so the Word and spreadsheet editors' Angular row cuts by the same rule as the chat's.
- **An editor's zoom control** (`zoom-steps`): a step is a tenth as a ratio within the editor's range
  (`stepZoom`, `canStepZoom`, `clampZoom`), the named zooms 50% to 400% that fall within it (`zoomChoices`,
  `isNamedZoom`, `zoomPercent`), and the fit of a page's width to its pane with no floor (`fitZoom`). The Word and
  spreadsheet editors' bottom bars step, list and fit by it.

## 0.1.0-alpha.30 - 2026-12-20

- **How a list action answers the rows selected** (`list-selection`): each action says how many rows it works on
  (`selection`: single, multiple or none); `selectionRefusal` says why one may not run for this many (none selected, or
  several for a one-row action), in the tree's words or the kit's; `selectedCountLabel` ("3 selected"); and with several
  rows selected a row menu offers one-or-more actions only (`offeredInRowMenu`).

## 0.1.0-alpha.29 - 2026-12-20

- **A framed editors page can ask its host to go to a place on the same site** (`coolms.editor.go` with `href`, a
  link of the trail in its bar): `readEditorMessage` takes it only when `href` is a path from the site's root with no
  backslash or control character (`siteAddress`); a host follows it through `safeReturn`, which knows its base.

## 0.1.0-alpha.28 - 2026-12-19

- **A save that succeeds ends in reading mode**, with what was just saved: the editor shows its own content read only
  and nothing is fetched again. A failed save stays editing, with its changes.

## 0.1.0-alpha.27 - 2026-12-17

- **`followPagePinch` takes an element without a cast**: the type of its box refused the DOM's own listeners.

## 0.1.0-alpha.26 - 2026-12-17

- **A pinch on an editor's page**: `followPagePinch(box, host)` follows two fingers on a page that is laid out anew for
  each scale (a document, a PDF, a spreadsheet's grid): while they move the host draws a CSS transform, and once they lift
  it lays the page out at the scale reached; `scrollAfterPinch` brings the point held back between the fingers. Only the
  page is scaled, never the bars around it, and the browser's own page zoom is not turned off. The box takes
  `touch-action: pan-x pan-y`. The steps are there by themselves too: `startPagePinch`, `movePagePinch`, `drawPagePinch`.
- **A file the person may only read** says so in one line: "View only: you can't edit this file."

## 0.1.0-alpha.25 - 2026-12-17

- **A person's initials, one rule**: `initialsOf(name, address)` gives up to two letters, from the name, else from the
  address ("ada.lovelace@" gives AL), so a person with no name is not a question mark. Empty when neither has a letter.
- **Types that grew in the two versions before**, for code that builds or narrows them by hand: `PickerState.offered` is
  required since alpha.23, and `EditorFrameMessage` has two more members since alpha.24, so an `else` after `ready` and
  `saved` is no longer `closed` alone.

## 0.1.0-alpha.24 - 2026-12-17

- **The editor page's mode in its address**: `EditorAddress.mode` is the fragment, `#edit` or `#view`;
  `editorAddress` writes it and `parseEditorAddress` reads it, null where the address says neither (the page decides).
- **The frame and its host say more**: the page says `coolms.editor.mode` right after `ready` and on each change; the
  host asks it to close with `coolms.editor.leave`, taken by `acceptsHostMessage` from the framing window alone, and the
  page answers `closed`, or `coolms.editor.stays` when the person stays. `readEditorMessage` reads any of them, or null.
- **A file open in a window over a page**: `parseFileFragment` and `fileFragment` read and write `#edit=./new.docx`
  (under the page's folder) and `#view=/a/b.pdf` (a whole path), each name URL-encoded; a `..`, an empty name or a hidden
  separator is refused.

## 0.1.0-alpha.23 - 2026-12-16

- **A picker that offers only some days**: `openPicker(value, opensOn, offered)` takes the days that may be chosen (a
  series' occurrences in the month shown, as the server answers them, for a date it skips), and `pickerOffered` gives
  it another month's days. `PickerDay.offered` marks them; a press or Enter on another day does not choose it. With
  none given every day is offered, as before. The core decides no occurrence itself: the host draws what it is told.
- **An empty date picker opens on a day that means something**: `openPicker(value, opensOn)` opens a picker with no
  date chosen on `opensOn` (an event's start, else today in the person's zone), never on January 1970; with neither,
  on today as the device has it. A date already chosen still opens where it is.

## 0.1.0-alpha.22 - 2026-12-15

- **A picture fits whole**: the zoom's `Fit` is 'width' (the default, unchanged: a page fills the box's width) or
  'whole' (a picture: all of it in the box, never enlarged past its own size). `openZoom` takes it and `resize`
  keeps it. For 'whole' the largest scale counts from the picture's own size where it is shown smaller, and a double
  tap goes to at least its own size.
- **A host's zoom step**: `zoomTo(state, scale, at?)` sets the scale between the fit and the largest, about the box's
  centre unless a point is given (a viewer bar's zoom in, zoom out, actual size, fit width).

## 0.1.0-alpha.21 - 2026-12-15

- **The zoom of a viewer's content**: `openZoom` (fit-to-width; a page taller than the box at its top, a shorter one
  centred), `pinch` about the point between the fingers, `pan`, `doubleTap` (fit-to-width and twice fit at the tapped
  point), `resize` (the content point at the box's centre kept, the zoom kept as a multiple of fit) and `transform`
  for a host to draw. The content never leaves its box where larger and sits centred where smaller; a box not yet laid
  out (width 0) holds scale 1 and a resize from it opens at fit. No rotation, no DOM.

## 0.1.0-alpha.20 - 2026-12-14

- **The kinds a host offers for creating**: `kindsThatOpen(kinds, hasEditor)` keeps the kinds whose editor, as the
  server names it (`opensWith.editor`: `word`, `spreadsheet`, `code`, `image` today), the host has, in the server's
  order; a kind naming no editor, or one the host lacks, is left out, so a file made there opens there.

## 0.1.0-alpha.19 - 2026-12-14

- **Drag and drop in the dual listbox**: `dragged` says which rows a drag carries (the selection when the grabbed row
  is in it, else that row; never a fixed one); `drop` moves them to the other side as the buttons do, or, on the
  chosen side, reorders them. The drop line names the row it sits before, so a search on the list changes nothing.
- **An orderable chosen list** (`createDualListbox(items, ids, { orderable: true })`, where order means priority): the
  chosen list keeps the order given and the order the person sets, and `chosenIds` gives it back in that order. Off
  (the default), the chosen list follows the items' order as before, and a drop on its own side changes nothing.
- **Reordering without a drag**: `reorder(state, 'up' | 'down' | 'first' | 'last')` moves the chosen side's selection
  in an orderable list (each row one place, the gaps kept; or all to an end), never past a fixed row (a drop on the
  chosen side keeps the same fences, landing at a fixed row it would pass; a row arriving from the other side goes
  after the last fixed row, where the buttons put it), with the same
  event as a drop; `key` answers Alt+ArrowUp/Down and Alt+Home/End on that side, so a keyboard, a screen reader or
  one finger can set the order a drag sets.

## 0.1.0-alpha.18 - 2026-12-14

- **A moved start time keeps the period's length**: the end moves by the same amount (10:00-11:00, start moved to
  15:30, gives 15:30-16:30), into the next day when it crosses midnight. Only when the period stood, timed; an end
  chosen itself never moves, and pressing days on the calendar is unchanged.
- **Month names in the person's language**: `PeriodProfile.words.months`, the twelve short names (January first), used
  by the field's text, its spoken label and `formatDate`; English when none are given.

## 0.1.0-alpha.17 - 2026-12-14

- **A numeric date profile joins the two ends with the word `to`**: both ends whole, in the profile's format, joined by
  the word in the person's language (`PeriodProfile.words.to`, default "to"), never an arrow: "2026-11-09 to 2026-11-11".
  The spoken label uses the same word.

## 0.1.0-alpha.16 - 2026-12-14

- **The period picker keeps the month and the keyboard together**: a month moved puts the keyboard on the same day of
  the month now shown (its last when shorter), even after a day of the month either side was chosen.

## 0.1.0-alpha.15 - 2026-12-14

- **The period** (`period`): one field for when something happens, a first and last day with times beside them when
  it is not all day. Its value is the wall-clock `{ start, end, allDay }` forms keep, unchanged going in and out. Its
  text follows the person's profile (date format, 12 or 24 hour time): "9-11 Nov 2026", "9 Nov, 10:00-11:00", both
  dates and times when it spans days; a numeric format shows each end in it, never the device's. A spoken label apart
  from the text. The picker as a reducer (a first and last day on one calendar, times, all day, months) with the month
  it draws (each day's place, today in the person's zone from the instant given), and refusals as sentences (an end
  before its start, a time that is not one). The profile date and time formats it reads are the ones the admin's
  range picker used, lifted here so every drawing shares them.
  A month moved in the picker moves the keyboard's day with it.

## 0.1.0-alpha.14 - 2026-12-14

- The session's calls to the server, beside its core, so every page that shares the sign-in makes them the same way:
  refreshOver (POST /api/v1/auth/refresh) and revocationOver (POST /api/v1/auth/logout) over a SessionHttp port (a
  JSON POST answered with status, headers and body; no platform types), refreshOutcomeOf (granted; rejected or
  confirmation-required on 401; confirmation-required, audience-not-granted, audience-required or refused on 403;
  rate-limited on 429 and unavailable on a 5xx, each with Retry-After; any other status an UnexpectedAnswerError),
  grantOf, retryAfterMs, problemType, and the identity problem types, WRONG_INTERFACE among them (a refusal of one call
  that keeps the session).

## 0.1.0-alpha.13 - 2026-12-14

- The editor shell's frame messages gain ready ({ type: 'coolms.editor.ready', path }): the page sends it once its bar
  and its close are drawn, so a host keeps a close of its own until then (a page that never comes up, a script error,
  a refused session never shut a person in its frame). acceptsFrameMessage takes it with the same origin and window
  checks as the others.

## 0.1.0-alpha.12 - 2026-12-14

- The split button core: one primary action, always one press and never in the menu (refused, it answers its reason
  instead, still one press to read it), and an arrow opening the further actions; no further actions, no arrow. The
  menu opens on its first item; the arrows, Home, End and type-ahead move over every item, a disabled one included so
  its reason is reached, wrapping; choosing a disabled item answers its reason and keeps the menu open; Enter or Space
  chooses an enabled one; Escape or a press outside close with focus back to the arrow, choosing returns it to the
  primary, Tab lets it move on. The host draws it (button, aria-haspopup="menu", menu, menuitem, aria-disabled items
  still focusable), words the reasons and places the menu.
- The editor shell core: what every editor page shares around its editor. The page address (a file by its path,
  the framed drawing, and where Close goes, accepted only as a same-origin path under the base once resolved, never the
  editors page itself), how a file opens from its rights and its kind's opening (write and an editor: editing; read:
  reading, said on the bar; neither: refused with one sentence), the mode switched in place, Save, Save and close and
  Save as (the version opened sent with every save; a file saved meanwhile is a conflict, never an overwrite; one
  deleted meanwhile says so), Close with Save, Discard or Cancel when there are unsaved changes, and which frame
  messages a host acts on.

## 0.1.0-alpha.11 - 2026-12-14

- The session core, moved from Workspace's session package: one sign-in's tokens kept, refreshed once at a time
  (across tabs by the host's lock), a refusal ending the session, the server's time read for lifetimes, and a registry
  of sessions by server. The host gives the ports (the store, the clock, the transports); the package names no
  platform. Workspace's packages and Site's editors page take it from here.
- The sign-in's browser names: SESSION_STORAGE_KEYS (the token pair, the refresh token) and SESSION_REFRESH_LOCK, exactly
  as Workspace has kept them, for every page on its origin that shares the sign-in; a spec holds them.

## 0.1.0-alpha.10 - 2026-12-14

- The create-file core follows the registry as served: a kind names what opens it (opensWith: editor, viewer) and its
  options' first values (optionValues, an image's width and height), which the dialog starts from on opening and on
  every kind chosen; the options form is the server form renderer's render definition. Which rule a name breaks
  follows the server's refusals: a forbidden character (/ \\ : * ? " < > |), a control character, two dots, a leading
  dot, too long, in the server's order. Two dots in a row are refused anywhere in a name, as the server refuses them
  ("Notes... draft" too). The reason 'slash' is now 'forbidden-character'.

## 0.1.0-alpha.9 - 2026-12-14

- The create-file core: the kinds the server offers for a folder (its creatable-kinds answer; none means the folder
  offers nothing to create), the kind and format chosen (another kind starts in its default format, its options
  cleared), the name typed without its extension (an extension the kind creates is taken off as typed) and the
  extension shown beside it, which follows the format and turns while a boolean option is on (Template: docx to dotx).
  It says which rule a name breaks (slash, dots, leading-dot, too-long; NAME_MAX 200) for each host to word, whether
  Create is ready, and the request the server takes; the kind's options
  form stays the host's form renderer's.

## 0.1.0-alpha.8 - 2026-12-13

- The quote core: the message a selection lies in (one, or none when it spans two), the fragment it quotes (the
  selected words with their spaces collapsed, at most 500 characters, only words the message holds), and what a quote
  shows (the fragment, marked when the original no longer holds it; the start of a whole message; or that the message
  was deleted, read from the answer's state or the older flag).

## 0.1.0-alpha.7 - 2026-12-13

- The links rule: a link in a message that shows its own address is shown short when long (its host whole, the start
  of its path, an ellipsis, 40 characters at most); the whole address stays the target. The address is read by the
  platform's URL parser, as the browser reads it, so the host shown is the one a press goes to (after any "@", a
  backslash ending it, tabs and line breaks dropped) and a host in another script shows in its ASCII form; a path shows
  its escaped letters as letters, but stays escaped where it would decode to an unseen or text-turning character; where
  there is no URL parser the address is shown whole. A link with its own words, or a mail address, shows itself.

## 0.1.0-alpha.6 - 2026-12-13

- The playback core: whether the server's answer for a file plays (shown as video or audio, with a URL), when to ask
  for a new URL (a minute before the one in use expires), what a media error leads to (a new URL once, giving up on an
  error soon after one), and where playing resumes after the URL is swapped (the same time, within the duration,
  playing again only if it was).

## 0.1.0-alpha.5 - 2026-12-13

- The drafts core: each composer's unsent draft kept by a key the host builds (a conversation, or a thread in it),
  the empty one for a composer with none, nothing kept for an empty draft, a draft forgotten after a send only while it
  still holds what was sent, a file that finished uploading after its conversation was left put into its draft, and
  forgetDraft for a conversation left or deleted.

## 0.1.0-alpha.4 - 2026-12-13

- The paste core: the files a paste into a message carries to attach (a screenshot, a copied image or file), each once
  and in order, read from both places browsers put them; and whether a file is an image, for its thumbnail.
- The package entry answers `default` beside `import`, so a test runner that resolves it the CommonJS way finds the
  build.

## 0.1.0-alpha.3 - 2026-12-13

- The composer core: what a key in the field does (Enter and Ctrl/Cmd+Enter send in a chat composer, Shift or Alt
  with Enter a new line, Enter a new line in a reply box, nothing while an input method composes), whether Send is
  offered (text or a file, and no send in flight or file still uploading), and how many rows the field takes from its
  measured height, growing to five and then scrolling.

## 0.1.0-alpha.2 - 2026-12-13

- The typing core: whom a conversation heard typing and when, who still shows (five seconds, never oneself),
  when the next one lapses, when one's own typing is sent again (at most every three seconds, at once after a
  message), and the line that says it in the host's words, English ones included.

## 0.1.0-alpha.1 - 2026-12-13

- The dual listbox core: two lists, each with its own search, selection and keyboard place; moves by click, buttons
  and keys, each returning what moved; fixed items shown but never moved.
- The tabs core: the tab shown and the tab the keyboard is on, the keys of the tabs pattern (round the ends, past
  disabled tabs, with or without choosing on focus), and the ids that tie a tab to its panel.
