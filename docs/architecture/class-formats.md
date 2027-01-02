# Class formats

A class can have pages from different releases in the same room. A Chromebook that has slept since Monday, a slow network or a tab left open can all bring back an older page. An older page can get newer music data wrong without knowing it.

So each page says what it can read. It names **formats**, not a version number.

| Format | Data | Baseline pages without it |
|---|---|---|
| `range-collection-1` | Ranges with individual note choices ([format](range-collections.md)) | Ask notes the teacher removed, skip notes the teacher added, or show nothing |
| `range-collection-2` | The same, version 2: double sharps and flats, and keys past seven signs ([format](range-collections.md#version-2)). Sent in Practice and Challenge | Refuse the range |
| `uncommon-names-1` | E♯, B♯, C♭ and F♭ to read and answer by name | Refuse a tuNotes range. In Uno Says and Yard Guard, leave the notes out without a word |
| `team-survival-1` | Hot Dog Relay as Team Survival ([rules](../doghouse.md)) | Show a relay with no note and no buttons |
| `chromatic-solfege-1` | Vocal drill ranges or movable Do with altered notes, including adaptive additions | Refuse the range or grade by letter alone |
| `slide-positions-1` | A game answered with trombone slide positions ([chart](../validation/trombone.md)) | Refuse the game |
| `merge-beats-1` | Mutt Merge with the beats goal ([rules](../design/mutt-merge.md#beats)) | Refuse the game |
| `level-meter-1` | A UIL level in one chosen time signature, with its figure and rest rules on ([stored form](../rhythm/uil-presets.md#one-time-signature)) | Refuse the exercise |

**The baseline** is every class message that production release `82e9a5a` reads. A page that declares nothing reads the baseline. It is recorded in `tests/fixtures/classroom/baseline-82e9a5a.json` and never grows.

## How it works

1. A page adds `?reads=range-collection-1,…` to the address of its class socket, once per connection. Older class servers ignore it.
2. The class server keeps the known names with that socket. It drops everything else and never repeats it.
3. `requiredFormats()` in `format-needs.ts` finds what a payload really uses, after its validator accepted it. It does not trust a label from the sender.
4. The class server also lists its own formats, as `classMode.reads`, so a newer page can tell when the server is older. It tells the teacher’s page which whole ranges it sends, as `classMode.sends`.

The declaration is not stored in the room. It disappears with the connection. It says which data formats a page reads and nothing about the student, the device or the browser. There is no counting or reporting.

## What the class server does with it

`Room.view()` builds every message to a page: launches, late joins, reconnects, pauses, reveals, projector demos and relay standings. It compares the page's names with what that message would contain. There is one rule and no other path.

- **The page can read all of it:** it gets the normal message.
- **It cannot:** it gets a *held* message with `classMode.held` and no music, scores or standings. Never a shortened activity. The seat, nickname and connection stay.

**A range that the page would not play holds nobody.** With **Keep each student’s range**, a Practice or Challenge page takes only the expansion and the key signature setting from the teacher’s range. This is so in every release since the baseline. A student page that cannot read the teacher’s range gets C major in its place, with those two settings, and plays the student’s own notes. Projectors show the teacher’s range and can still be held. So can games, and anyone whose page cannot read another part of the activity.

| Who is held | What happens |
|---|---|
| Student | Stays in the class and can warm up. The teacher's roster marks the seat `held`, and nobody waits for its answer |
| Projector | Shows join information |
| Second teacher tab | Keeps the roster, the controls and the activity's name. It still asks before replacing the activity |
| Teacher who launches | The launch is refused and the class carries on. That page could not have run the activity |

Released pages do not know `held`. They get messages they already understand. At the launch they get the activity's name, so they open its address and load the newest version from the site. If that did not help, they get the waiting room and one sentence: "Refresh this page to join in. Your place is saved."

### Getting a page up to date

Every launch opens the activity's address, and that loads the newest page. A held page does it too, once per round. Most students notice nothing. The code is in `held.ts`.

If the page is still held after that, it shows the waiting room at `/class/?held=<round>`. The round in the address is what stops a page from loading again by itself. The student sees "Your class started Hot Dog. Get the newest tUno to join in. Your place is saved", one button and the practice card. If the button does not help yet, the page says that the newest tUno isn't here yet and suggests practicing for a minute. Practice stays open with the button above it. The next activity that the page can show takes the student along.

- **No reload during play.** A page never loads by itself while an activity from this round is open.
- **Same seat.** Nothing in this path clears the seat, so there is no second nickname.
- **Projector.** Join information, plus one line and a **Refresh** button. No names or counts of who is behind.
- **Teacher.** The roster says **Updating page**, then **Needs a refresh** after five seconds. One line says how many, and that everyone else can play. Before a relay starts it says that these students join the next one if the teacher starts now. The choice is the teacher's.
- **Couldn't open it.** See below.

The wording says that the page is behind. It never suggests that the student did something wrong ([P04, P07, P12 and P14](../pedagogy.md)).

### The page checks too

Names are a promise. `receiveActivity()` in `receive.ts` is the check. Every message to a student or projector goes through the validators that the class server uses, before anything on the page reads it: tuNotes, games, live and independent Uno234, Rhythm Craft, the tools and a student's own relay range. If one refuses, the page treats the activity as held and follows the same path as above. It never shows part of it.

The page also reports `cannot-open`. The class doesn't wait for its answer and the relay passes over it. If the class server is older than the page, its relay has another shape. Then the teacher's page does not offer **Whole-class relay**, and no page opens an old one. If an activity fails while it opens, the student sees a sentence, **Refresh** and a way to practice, not an empty screen.

**Hot Dog Relay passes over held students.** Their turn goes to a teammate with no miss, no used return and no lost point. This starts and stops by itself, and lasts up to 30 seconds after a held page leaves to update. The relay keeps this in memory and stores nothing. A student who arrives after the start waits for the next round, as before.

The gate decides who can read a format. It does not decide whether tUno sends it. [`sending.ts`](range-collections.md#sending) does, with one switch each for complete keys, note choices and double accidentals.

### Rolling back

To stop new sharing, set the relevant switch (`completeKeys`, `noteChoices` or `doubles`) to `false` in `src/shared/sharing/sending.ts` and release that. The gate, the readers and every open room go on. Teachers read that the range can’t be sent right now, and saved lessons stay on their boards. Never put a class server without this gate back while rooms from the last 8 hours can still be open: it would send the stored round to every page.

## How ranges reached classes

1. **The gate was released** in `81ce5ca`, on tuno.cc since December 26, 2026. From then on every page in a class says what it reads.
2. **Complete keys and version 1 note choices** are sent whole. `uncommon-names-1` and `range-collection-1` already had the meaning they needed. `needsUncommonNames()` now also finds these notes in Practice and Challenge with movable Do. Baseline pages refuse them there too, and until then nothing sent them. The name means what it always meant.
3. **Double accidentals have their own name**, `range-collection-2`. A page that reads E♯ does not read F𝄪. Release `5fbe8726` put the reader on tuno.cc and its class server before sending was enabled for Practice and Challenge.

**Mixed releases.** An older teacher page on a new class server sends what it always sent, and says what it leaves out. A new teacher page on an older class server would have been shortened there, so it refuses until the server names what it sends.

`tests/class-delivery.test.ts` checks every path with the real class server, and `classroom/mixed-version-rehearsal.mjs` with real builds of older releases.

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
