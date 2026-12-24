# Class formats

A class can have pages from different releases in the same room. A Chromebook that has slept since Monday, a slow network or a tab left open can all bring back an older page. An older page can get newer music data wrong without knowing it.

So each page says what it can read. It names **formats**, not a version number.

| Format | Data | Baseline pages without it |
|---|---|---|
| `range-collection-1` | Ranges with individual note choices ([format](range-collections.md)) | Ask notes the teacher removed, skip notes the teacher added, or show nothing |
| `uncommon-names-1` | E♯, B♯, C♭ and F♭ to read and answer by name | Refuse a tuNotes range. In Uno Says and Yard Guard, leave the notes out without a word |
| `team-survival-1` | Hot Dog Relay as Team Survival ([rules](../doghouse.md)) | Show a relay with no note and no buttons |

**The baseline** is every class message that production release `82e9a5a` reads. A page that declares nothing reads the baseline. It is recorded in `tests/fixtures/classroom/baseline-82e9a5a.json` and never grows.

## How it works

1. A page adds `?reads=range-collection-1,…` to the address of its class socket, once per connection. Older class servers ignore it.
2. The class server keeps the known names with that socket. It drops everything else and never repeats it.
3. `requiredFormats()` in `format-needs.ts` finds what a payload really uses, after its validator accepted it. It does not trust a label from the sender.
4. The class server also lists its own formats, as `classMode.reads`, so a newer page can tell when the server is older.

The declaration is not stored in the room. It disappears with the connection. It says which data formats a page reads and nothing about the student, the device or the browser. There is no counting or reporting.

## Adding a format

You need one when released pages would refuse the new data, misread it or drop part of it. A test fails when a class can send a new field, choice or activity that the baseline does not have. It cannot see a new *meaning* for data that already existed, such as E♯ in a list of notes. Think about that case yourself.

1. Add the name to `formats.ts`. End it with a version number.
2. Find it in `format-needs.ts`. Look at the data, and be exact: too broad holds back pages that could have played.
3. List the new field in `tests/class-formats.test.ts`, with one payload that needs the name and a similar one that does not.
4. Release the reader and its name before anything sends the format.

**Never rename, reuse or redefine a name.** Double accidentals, for example, need their own name. `uncommon-names-1` will always mean these four notes.

`requiredFormats()` reports `unregistered` for a collection version it does not know. No page can declare that, so nobody receives it.

## Retiring names

After a school year or so, record a new baseline from a release that everyone has, and fold its names in. Pages older than that release then stop getting ordinary activities, so decide it on purpose. `tests/fixtures/classroom/record-baseline.mjs` writes the file.
