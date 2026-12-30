# Hot Dog Relay · Team Survival

**Teacher explanation** — “One player per team gets four beats. Each correct note earns a point. Miss and you’re in the Doghouse. Get five right to come back, up to three times. Last team standing wins. At five minutes, fewest players missing wins. Points break ties.”

## Rehearse locally

Use Node 24.22.1 or later in the 24 line. From a checkout with the official art, start the client build and local Worker together using the [classroom instructions](../classroom/README.md#run-locally).

```sh
npm ci
npm ci --prefix classroom
npm run build:official
npm --prefix classroom run dev
```

1. Visit http://127.0.0.1:8787/ and choose **Start class**. Open the projector from the room menu. Keep all windows on this origin. Use a second browser profile for the student join link. Choose the instrument and range in the lobby.
2. For a full band, run `node classroom/team-rehearsal.mjs ABC234 49` in a second terminal, substituting the room code. The harness uses loopback only. Each additional seat is a real authenticated WebSocket client. Use 5 for a short rehearsal. There is no bot role in the Worker.
3. As teacher open Hot Dog under Play Time. Choose **Whole-class relay**, **Open class relay** and confirm. Students click **I’m ready**. Choose zero to three returns, then **Start relay**. One projector provides the click. Use its sound button if autoplay is blocked. The private teacher click is an alternative. Students have no click or reward sound.
4. Answer incorrectly. In the Doghouse get four correct, make a mistake, then correct it. Look for preserved progress, a personal celebration, a saved return and a full competitive opening. Try **Eyes up** and resume. **End round** returns to the lobby without awarding a win. A natural finish offers **Rematch** with a fresh ready roster and shuffle. **End class** releases the test seats.

## Contract and rules

- [Worker](../classroom/worker.js) uses existing seat tokens, server aliases, round UUIDs, SQLite state, WebSocket attachment roles, removal, retirement, expiry and cleanup. No proficiency, real names, accounts or new durable records. An active client needs a connection. Independent and shared-device play use their own unchanged local rules.
- [Round engine](../classroom/hot-dog.js) validates ready materials using the existing activity codecs. The teacher starts with at least two connected ready players. Fisher–Yates shuffle and round-robin allocation give a size difference of at most one. Two or three players play singly. Otherwise choose up to six teams, aiming for at least three seats each and favoring an even divisor within one group of that count. Above 35 use six to keep turns close. At 9, 15, 24, 35, 50 and 64 seats this gives 3, 5, 6, 5, 6 and 6 teams.
- The original team size never changes. Disconnecting leaves the same credential, queue, outstanding prompt and clock running. A missed competitive window counts once. No timeouts apply to Doghouse questions. Reconnect or refresh restores current personal state. Release or teacher removal deletes eligibility and outstanding claims, retains earned team points and counts the departure as missing. A fresh credential has to wait for the next round. No substitutions. Disconnected recoveries can keep a team in contention until the bell.
- One second of initial lead-in, then fixed four-beat windows. One player per nonempty team. The server chooses written pitches from each validated range. A competitive submission names the written pitch. Only the assigned player may answer once within the server window, opening inclusive and deadline exclusive. No client timestamp, success flag or early queue movement. A miss immediately starts recovery if allowed. Teams advance together at the boundary. Tempo rises from 60 by five, capped at 180, when every nonempty lane has wrapped at least once since the last increase. Pauses shift timestamps and the five-minute deadline. A fractional last window is left empty. The last seconds still count for recovery.
- Correct competitive notes add one point. A fourth miss after three actual returns means permanent Sidelines. A student on the Sidelines is still on the team and can practice and cheer until the finish. See [private practice](#private-practice). Doghouse answers use the same answer method as a turn, which is note names, whatever the student last used in solo tuNotes. See [one way to answer](#one-way-to-answer). The server checks the pitch. It still accepts fingering, solfège and piano answers from pages opened before this rule. Errors keep the pitch and credit, advance the submission token and give note-specific feedback. A corrected miss reappears after three further correct answers if the visit lasts that long. No microphone activation. Five correct earns eligibility immediately. Qualification counts at the bell. The return allowance is consumed only on opening.
- [Alternate placement](../src/shared/classroom/survival.ts) is shared with [Phase 4](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/lab/survival.ts). Protect the announced chair, keep claims in order and alternate with ordinary players where possible. Compress spacing near the bell. A vacant lane needs at least one beat of notice. More claims than complete windows, a win or a teacher stop can prevent another turn. Empty teams keep advancing on the same clock. A whole class in recovery can return or reach the bell.
- Last team standing wins at a common handoff, even when its final participant is recovering. Simultaneous final competitive exits share the win. Removal does not count as a competitive exit. The bell ranks contenders by original seats less eligible seats, then points. Eligible includes playing, waiting, earned and admitted players. Out, gone and still practicing for a return count as missing. Exact ties stand. The wall star indicates the same ordering before the bell. Standings update publicly at handoffs. Only current and upcoming aliases, aggregate numbers and team identity appear on the wall.
- [Shared celebration](../src/shared/ui/celebration.ts) uses Show & Tail’s dialog, buddy poses, character rewards, motion settings and caller-provided audio. A live transition from recovering triggers a silent three-second personal reward. Continue, Escape, visibility loss, disconnect, pause, disposal, outcome or an approaching cue dismiss it. A freshly mounted qualified device cannot replay it. The teacher sees private progress and a check flag after three mistakes in a visit or 45 seconds without recovery input. These are prompts to look, not diagnoses.

## One way to answer

Turns, the Doghouse and private practice share one answer method, `relayInput` in [the student page](../src/apps/tunotes/ui/class-hot-dog.ts). Today that is note names. The method picker is hidden and locked during a round, so controls taken from solo tuNotes could leave a student with a fingering layout that doesn't fit their hand and no way out. That happened in a class on December 26, 2026. The relay neither reads nor changes the student's saved solo method and instrument. Their own note range still applies.

If turns ever use another method, change `relayInput` and the class server's check for a scored answer together.

## Private practice

Every student on a team can play notes from their own range, by [the same answer method as a turn](#one-way-to-answer), whenever the round leaves them free. That includes students who are out. It is private and unscored. Points, returns, eligibility, standings and the outcome never depend on it.

| The student | During free time | After a turn, the Doghouse or a pause |
|---|---|---|
| has not chosen | sees an invitation and a **Practice** button | sees them again |
| chose **Practice** | is practicing | goes back to practicing, including after a last miss |
| chose **Stop practicing** | watches the team, with **Practice** still there | keeps watching |

- [The rule and the choice](../src/apps/tunotes/engine/waiting-practice.ts) are separate from the page. `choice` is what the student decided. `question` is what is on screen. Gameplay clears only the second, so an interruption is never mistaken for a decision.
- Free time means waiting, a return earned, back in rotation or out. It ends when the server names the student next. It starts again when their four beats are over. A result stays up for 1.4 seconds, and a return celebration finishes, before practice comes back by itself. Pressing **Practice** starts at once.
- The choice and the missed notes waiting for review last for one round on one open page. A rematch asks again. So does a refresh, since nothing is stored. A student who had stopped is asked, never restarted.
- Practice sends nothing and stores nothing. The server does not know who is practicing, so no teacher, teammate or projector view can show it.
- Changing between practice, the Doghouse and a turn clears pending letters and held keys. An announced turn opens on time. If the last teammate still in could miss, a student with an earned return can be on without being named next. Practice waits until that handoff, one turn at most, and the page says **Your turn could come at any moment**. If a turn still replaces practice without its cue, for example after a stalled connection, answers stay closed for the first 0.6 seconds so a press meant for the practice note cannot be scored. Repeated keys and the other [input rules](pedagogy.md) are unchanged.
- Out students keep their team name, live score, standings, who is playing now and next, and **Go team!** While practicing they keep the team line, the current player and **Go team!** The wording says they are still on the team and never suggests that practice earns another return.
- An everyday name for an uncommon note, such as F for E♯, teaches the link ([B08](pedagogy.md)). Practice shows the lesson for its own note at once. A turn or the Doghouse shows it only with the class's result. Neither shows the other's.
- No microphone. Someone who joins after the round starts has no team or range yet and waits for the next round.

## Later: a relay dashboard

Not built. Approved directions for a separate change, after classroom observation under [#147](https://github.com/butterfras-code/tuno/issues/147):

1. Three fixed columns, so the music and the answer controls never move.
2. Scores change at handoffs, using the updates the relay already sends.
3. Teammates may see who is playing, whether the team scores and how it is going. That is part of team play. Individual rankings, blame and singling out students who struggle stay out.
4. Say **next** when the server has decided it. Avoid exact predictions further ahead.
5. Whether standings stay visible all the time depends on what the classroom shows.

## Transport and operating limits

The Durable Object timestamps opens from the previous boundary. A warm timer wakes the room, with a persisted alarm 500 ms later as fallback. Every command first resolves overdue windows. Repeated alarms are harmless. Room expiry takes precedence. No per-beat requests. Clients map server time to local monotonic time at receipt and derive pulse and audio locally. A slow frame or suspended browser does not extend a window. Single-direction delay reduces visible answer time. There is no school-network compensation or device trust. Check delivery on managed Wi-Fi before rollout. Refresh old tabs and finish active rooms before changing Worker and Pages versions. A previous relay state requires a new round.

Each accepted change reads and replaces one bounded room snapshot. Queue operations are linear in a team, plus a roster summary for the teacher. A full boundary fan-out visits every socket, each with up to six aggregate teams. Private responses normally go only to the teacher and that seat. Timer cost depends on tempo, not the number of students tapping a beat. Keep the room open only as long as needed. The measurements below are application JSON, excluding framing, TLS, handshakes, keepalives and asset downloads. They include setup and the first full game through results. They do not measure Cloudflare CPU billing, cold starts or WAN latency.

| Seats | Commands | In / out MB | Largest teacher / student / wall bytes | Handoffs observed incl. first | Wall delivery p95 / max ms |
|---|---:|---:|---:|---:|---:|
|50|1,256|0.16 / 33.11|15,567 / 2,196 / 1,174|93|11 / 57|
|64|1,315|0.17 / 41.83|19,352 / 2,218 / 1,178|92|13 / 152|

One scripted room per size, running concurrently on local Wrangler. The largest single delay across the five sizes was 428 ms at 35 seats. Treat these figures as workload examples. Projector frame arrival is distinct from beat-grid arithmetic, speaker latency and physical drift. Use a local Worker on 8895 with `node classroom/team-rehearsal.mjs --measure 6 24 35 50 64`. On 8787 run the [browser and protocol rehearsals](../classroom/README.md). The original single-queue checks and documentation remain available at d05d111. The [lab](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/lab/README.md) preserves that controller for historical comparisons.

## Why fewest missing?

In a checkout of [commit `8964e789`](https://github.com/butterfras-code/tuno/tree/8964e7890caf3bb097877291f0117f83db3b5d01), run `node lab/team-size.ts > fairness.jsonl`. The study reuses Phase 4 populations and trajectories for seeds 50001–50500 in 13 class and team-count combinations. Each row has win flags in raw count, fraction and fewest-missing order. Rescore the same bell events with points second. Keep early endings unchanged. Count all tied winners once per team appearance. A classroom is the sampling unit, since teammates and opponents share the same clock and ending.

At 50 seats, raw count gives the larger teams an 11.45 percentage point advantage and fraction still gives 7.55. Fewest missing gives −0.85 points (approximate 95% interval −3.99 to 2.29 across 500 rooms). The winning set changed in 87 rooms versus count. At 64 the three gaps are 12.85, 8.15 and −1.10 points. With the same number of scheduled answers per team, the cost of losing a player is one for everyone. No teacher needs to rank readers. This does not equalize every opportunity. Eight-member teams averaged 12.66 openings per seat versus 11.33 on nine-member teams. Five teams of ten removed that difference but increased the median of classroom median waits from 21.1 to 27.5 seconds. At 64, four equal groups increased it from 30.8 to 54.6 seconds.

Small-team attrition, unequal skill mix and students who stop recovering can still change the experience. The study uses the [synthetic musician model](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/lab/MODEL.md), fixed Phase 4 parameters and simulated attention. Changing the winner calculation cannot estimate how players respond to the standings. No simulated result measures fun or willingness to replay. Check the explanation, pressure, screen readability, timing and desire to play again with actual musicians under #147.
