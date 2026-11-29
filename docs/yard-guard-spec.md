# Yard Guard — v1 Design Specification

**Route:** `/notes/?game=yard-guard` (launched from `/arcade/`, alongside *Uno Says* and *Hot Dog*)

## 1. Overview & Theme

**Yard Guard** is a single-player musical arcade defense and resource-management game that tests sustained note-reading accuracy under escalating pressure.

- **Premise:** Uno guards the backyard while squirrels in the oak canopy overhead drop acorns, pinecones, and falling limbs. Uno—and any recruited dog bandmates—automatically fire musical soundwaves upward to clear falling debris.
- **Tone:** Playful, charming, and non-violent. Falling objects startle and annoy the dogs rather than injuring them; when a dog loses Patience, it trots back inside the house.

---

## 2. Finalized v1 Gameplay & Mechanics

### Core Loop & Economy
- **Decoupled combat with passive auto-fire:** Players do not manually aim. Active dogs automatically fire musical soundwaves upward at their current **Tempo** rate.
- **Pure Treats economy:** Reading notes accurately earns **Treats** (spendable currency for upgrades and abilities) and restores **+10% of max Patience** on **every active dog** per correct note.
- **Strict sequential queue:** The note at the front of the queue must be answered correctly to advance.
- **Wrong input penalty:** Incorrect answers deduct **4 Treats** (floored at `0`), reset the answer streak, and leave the front note in place (anti-spam safeguard without negative debt).

### Note Queue Display
- Built as a responsive extension of the shared vector staff (`renderStaffQueue` in `src/apps/tunotes/ui/staff.ts`).
- Displays **4 notes minimum** on narrow/mobile screens (`320px–400px`) and scales dynamically with available width up to **10 notes** on wide/desktop screens.
- Clearly highlights the active front note and supports multi-clef custom presets cleanly with inline clef transitions.

### Input Modes
- Reuses `noteEntry` and `arcadeKeys`:
  - **Note Names** (on-screen bone buttons + `A`–`G` keys + arrow accidental modifiers)
  - **Piano** (on-screen keyboard)
  - **Brass / String Fingering** (touch buttons + keyboard held fingerings + Space open)
- **Microphone input is hidden for v1** (`allowMic: false`), avoiding speaker feedback bleed and instrument pickup delays while clicking upgrades.
- **Physical input queue constraints:** Reuses *Uno Says*'s `disjointFingeringNeighbors` filter so consecutive queued notes in Fingering mode never share overlapping physical fingerings when disjoint alternatives exist in the pool.
- **Keyboard shortcuts:** Number keys **`1`–`6`** trigger the 6 upgrades and abilities across all input modes; **`Escape`** toggles Pause/Resume.

### Pool-Size Treat Multiplier
- Scales continuously from `pool.length`, clamped at **`0.5×` minimum** and **`2.0×` maximum**:
  - `poolSize <= 5`: `0.50×`
  - `5 < poolSize <= 8`: linear `0.50× → 1.00×`
  - `8 < poolSize <= 15`: linear `1.00× → 1.50×`
  - `15 < poolSize < 30`: linear `1.50× → 2.00×`
  - `poolSize >= 30`: `2.00×`
- Correct reward = `Math.round(10 * multiplier)` Treats (`5` at `0.5×`, `10` at `1.0×`, `15` at `1.5×`, `20` at `2.0×`).
- Affects **Treats earned only**; the `+10%` Patience recovery per correct note stays constant.

### Faster Run-Scoped Adaptive Mode
- Available as a setup toggle for **all** presets and custom ranges (not restricted to built-in catalog presets).
- Run-scoped: resets at the start of each run so `tuNotes` Practice mastery records are unaffected.
- **Expansion gate:** After `>= 8` answers since the last expansion with `>= 87.5%` accuracy (`7/8`) over the recent window and a current streak `>= 3`, expands the active pool outward by one diatonic step (up to ±4 ledger lines within active clef/content/accidental rules, clamped to the active instrument's fingering chart when using Fingering input).
- Newly unlocked notes immediately join the active pool and dynamically update the Treat multiplier.

### Mid-Game Range Adjustment
- A **Change Range** control is always reachable during active play (and gently highlighted when average Patience/Treats run low or mistakes pile up).
- Opening the shared `rangePicker` `<dialog>` **auto-pauses** the game.
- Selecting a new preset or custom range:
  - Updates the active pool and immediately rescales the Treat multiplier.
  - **Revalidates the visible note queue in place**: keeps notes that remain in the new pool and replaces only out-of-range notes.
  - If Fingering mode is active and the newly chosen range falls outside the instrument's fingering chart, displays a prominent warning banner and automatically falls back to **Note Names**.
  - Remains local to Yard Guard (`tunotes:yard-guard-settings`) without mutating `tuNotes` Practice's default preset.

---

## 3. Threats, Pack & Upgrades

### Pack & Patience
- **Max pack size:** **4 active dogs** (all **Uno** instances via `animatedUno()` for v1, inheriting Fireside Holiday costumes and animations).
- **Starting Patience:** Lead Uno starts with **10 Patience**; recruited Unos start with **5 Patience**.
- **Smooth bone-shaped Patience meters** sit directly above each dog.
- **Bonk (Stun):** Un-intercepted debris reaching the grass bonks the nearest active dog horizontally, briefly stunning them and draining Patience.
- **Retreat & Game Over:** When a dog's Patience reaches `0`, they trot back inside the house. Retreated slots can be refilled via **Ensemble**. When `0` active dogs remain, the run ends (`Game Over`).

### Threats & Escalation
- **Acorns:** `1 HP`, fast (`88 px/s` base), `1.0` annoyance, `600 ms` stun.
- **Pinecones:** `3 HP` (`+1 HP` every `95 s` after `180 s`), medium (`65 px/s` base), `1.8` annoyance, `900 ms` stun (introduced after `14 s`).
- **Falling Limbs:** Variable-size branch threats (introduced after `38 s`): small (`0.76×` size, `0.7×` HP, faster `50 px/s`), medium (`1.0×` size, `8 HP` base + `+1 HP` every `65 s` after `70 s`, `44 px/s`), large (`1.3×` size, `1.35×` HP, `40 px/s`), plus a rare giant mega branch (`1.65×` size, `2.0×` HP, `4.5` annoyance, `35 px/s`, unlocked after `48 s`).
- **Independent squirrel pressure:** Starts with `2` squirrels and spawns additional squirrels (`2 → 10`) both over elapsed time (every `21 s` early with a `6 s` lead / `55 s` past `2 min`) and by note milestones (every `16` correct notes). Squirrels scurry faster, tighten windups (`420 ms → 240 ms`), fire faster (`2450 ms → 850 ms` floor), and objects fall faster (`1.0× → 2.15×` speed) as the run deepens.
- **Sky Intruders (Gap-Bridging & Max-Level Overdrive):**
  - When a player's pack DPS potential (or unspent Treats before maxing out) exceeds baseline squirrel pressure, a **Sky Intruder Director** dispatches flying **Birds** (dropping fast speckled **Eggs**) and **Delivery Quadcopters / Drones** (dropping heavy cardboard **Packages**, including oversized high-HP deliveries) to close the power gap.
  - Once all `4` Unos reach max **Tempo (Lv 8)** and **Resonance (Lv 6)**, **Max-Level Overdrive** scales sky-intruder HP/s upward continuously without a cap so maxed packs cannot coast AFK and must keep reading notes to fuel abilities (**Fermata**, **Fortissimo**, **Dog Food**). **Fermata** freezes flying Birds and Drones mid-air alongside falling debris.

### Lasting Upgrades (Escalating Treat Cost)
| Key | Upgrade | Effect | Initial Cost | Scaling | Cap |
| --- | --- | --- | --- | --- | --- |
| `1` | **Tempo** | Increases auto-fire rate (`1450 ms / (1 + 0.25 * Lv)`) | 25 | `×1.45` (rounded to 5) | Lv 8 |
| `2` | **Resonance** | Soundwaves ricochet to extra targets (or rebound on surviving lone targets) | 35 | `×1.55` (rounded to 5) | Lv 6 |
| `3` | **Ensemble** | Recruits another Uno (`5` max Patience) into an open slot | 60 | `×1.60` per recruit (rounded to 5) | 4 active dogs |
| `4` | **Dog Food** | Raises max Patience by `+10%`, restores `+25%` Patience, and clears stuns on all visible active dogs | 25 | `×1.35` (rounded to 5) | Repeatable |

### Instant-Trigger Abilities (Escalating Treat Cost per Use, Not Banked)
| Key | Ability | Effect | Initial Cost | Scaling | Guard / Cooldown |
| --- | --- | --- | --- | --- | --- |
| `5` | **Fermata** | Freezes falling debris & pauses new squirrel drops for `5.0 s` while dogs keep firing | 25 | `×1.40` (rounded to 5) | Disabled while active + `1.5 s` cooldown |
| `6` | **Fortissimo** | Sonic shockwave dealing `8` damage to all threats, pushing survivors up `180 px`, and resetting squirrel windups | 35 | `×1.40` (rounded to 5) | `1.5 s` cooldown |

---

## 4. Run Lengths & Persistence

- **Timer setting:** `2 min` (`120 s`), `5 min` (`300 s`), or `Endless`.
  - Surviving the `2 min` or `5 min` timer wins the run (`Yard Secured!`).
  - `Endless` escalates indefinitely for high-score chasing.
- **Local storage (`v1`):**
  - `tunotes:yard-guard-settings` — remembers last selected preset/custom range, timer mode, Adaptive toggle, and sound mute preference.
  - `tunotes:yard-guard-best:<mode>` — local personal bests (best wave/time & Treats earned).
  - Kept separate from `tuNotes` `NotesStore` history and sharing links for v1.

---

## 5. Responsive Layout Targets

Validates cleanly across all primary profiles in `scripts/viewport-profiles.mjs` (plus secondary/stress profiles):
- **Desktop / Classroom / Chromebook** (`1920×1080`, `1366×650`, `1280×600`): 2-column layout with Yard + Upgrades on the left and Queue Staff + Note Entry on the right so everything fits above the fold with up to 10 queued notes visible.
- **Phone & Galaxy Z Fold8 Cover** (`390×844`, `360×640`, `400×650`, `400×550`, `320×568`): compact vertical stack (HUD → Yard → 3×2 Upgrade/Ability strip → 4+ note Queue Staff → Note Entry) with `>= 48px` primary touch targets and zero horizontal page overflow.
