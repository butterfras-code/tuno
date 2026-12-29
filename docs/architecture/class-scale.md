# What a class costs

tUno is free, so Class Mode should stay inside the Cloudflare plan it already has. This page says how to check a change, and what the numbers were on 24 December 2026. The [December capacity assessment](https://github.com/butterfras-code/tuno/blob/8964e7890caf3bb097877291f0117f83db3b5d01/docs/evidence/classroom-december/capacity.md) has the pilot plan and account notes.

## Check a change

Run this before and after any change to `classroom/`, to class messages or to how often a page sends something.

```sh
npm ci --prefix classroom
npm run build:official
node classroom/scale-check.mjs                   # an ordinary range
node classroom/scale-check.mjs --range largest   # the longest one
```

It takes about a minute. It starts its own local class servers and fills rooms of 1, 32 and 64 students, with a teacher and a projector. It prints requests, messages, data, database rows and server time for joining, idling, practice, a live note, a live Challenge, a reconnect of the whole class and Team Survival. Then it estimates a busy lesson. The same data goes to `dist/validation/class-scale.json`.

## What to look at

1. **Idle must cost nothing.** No messages while a class waits or practices alone. A timer or a heartbeat on the server keeps the room awake, and that is billed.
2. **Rows written** run out first. Saving once per answer is normal. Saving on every tap or tick is not.
3. **The teacher's roster grows with the square of the class.** Each student's update sends the whole roster, so 64 students cost about four times as much as 32. Do not send a roster to students.
4. **Messages to pages are free of charge.** They still use school Wi-Fi and the teacher's computer.

Prefer one complete message over a clever stream of changes. A page that reconnects or misses a message is then always right again. Consider changes only when a measurement here shows a problem.

## Numbers

**Measured** locally with the script. Rows and messages are exact for that script. Data is before compression.

| 64 students | Messages in | Messages out | Data out | Rows read | Rows written |
|---|---|---|---|---|---|
| Everyone joins | 128 requests | 192 | 0.3 MB | 5,503 | 195 |
| Idle or practicing alone | 0 | 0 | 0 | 0 | 0 |
| Launch, everyone reports ready | 129 | 194 | 1 MB | 9,546 | 1 |
| One live note | 66 | 260 | 0.8 MB | 5,140 | 130 |
| One-minute live Challenge | 768 | 832 | 12 MB | 57,664 | 768 |
| Everyone reconnects | 128 requests | 320 | 3 MB | 10,112 | 0 |
| Team Survival, 24 seconds | 60 to 85 | 520 to 560 | 2.1 to 2.5 MB | 5,500 to 7,000 | 70 to 90 |

With 32 students the Challenge sends 3.2 MB and reads 16,544 rows. Team Survival varies from run to run because the game does.

**Estimated** from these parts: one busy 45-minute lesson with six launches, ten live notes, two live Challenges and a five-minute relay.

| Students | Requests | GB-s | Rows read | Rows written | Lessons a day on Free | Lessons a month on Paid |
|---|---|---|---|---|---|---|
| 32 | 660 | 39 | 139,000 | 2,800 | about 35 | about 1,500 |
| 64 | 1,190 | 39 | 390,000 | 4,400 | about 12 | about 850 |

On Free the rows written and read end the day. On Paid the included million requests end first, and a second million costs $0.15. Everything else stays far below the included amount.

**Assumed:** the lesson above, the account has no other use, and only work counts as active time outside a relay. In a relay the room is awake for all five minutes.

**Not measured:** Cloudflare's own bill, real devices, school Wi-Fi and several classes at once in this run.

## Billing rules

Read on 24 December 2026. Check them again before a decision: [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/), [lifecycle](https://developers.cloudflare.com/durable-objects/concepts/durable-object-lifecycle/).

- Workers Paid costs $5 a month. Static files are free.
- 20 incoming messages count as one request. Opening a connection is one request. Outgoing messages are free.
- A room is billed for time as 128 MB while it works. With hibernating connections, as here, waiting is free. A pending `setTimeout` prevents that. Team Survival uses one for its beat, on purpose.
- Setting an alarm counts as one written row.

| Durable Objects | Free, each day | Paid, each month | Then |
|---|---|---|---|
| Requests | 100,000 | 1 million | $0.15 a million |
| Time | 13,000 GB-s | 400,000 GB-s | $12.50 a million |
| Rows read | 5 million | 25 billion | $0.001 a million |
| Rows written | 100,000 | 50 million | $1 a million |

## What format checking added

Compared with `99a4d60`, before [class formats](class-formats.md): no more rows written, up to 2% more rows read while joining and none elsewhere, and 0.3% to 4% more data in a class of 64. The added data is the list of names in each message.

## What whole ranges added

**Measured** locally on 27 December 2026, before and after classes could send complete keys and note choices, with the script's ordinary range and then with `--range largest`. That is four octaves with both names of every black key, an octave more than the largest size on Chromatic Tug's ruler: 87 notes, 1 KB instead of 0.5 KB.

| Data out | Before | After | Largest range |
|---|---|---|---|
| 1 student: launch | 6 KB | 6 KB | 9 KB |
| 1 student: one live note | 10 KB | 10 KB | 13 KB |
| 32 students: launch | 325 KB | 331 KB | 380 KB |
| 32 students: one live note | 294 KB | 299 KB | 365 KB |
| 64 students: launch | 1,060 KB | 1,068 KB | 1,166 KB |
| 64 students: one live note | 808 KB | 815 KB | 946 KB |
| 64 students: one-minute Challenge | 11,696 KB | 11,739 KB | 12,160 KB |
| 64 students: everyone reconnects | 3,040 KB | 3,051 KB | 3,211 KB |
| Largest message, 64 students: teacher, student, projector | 23, 2.2, 1.2 KB | 23, 2.2, 1.3 KB | 23, 3.4, 1.7 KB |

Requests, messages and rows written are the same in all three, for every step except the relay, whose game varies. So are rows read, except while joining (within 3%). Idle still costs nothing. The small increase after the change is the two lists of names.

**Estimated** for the busy lesson above with 64 students and the largest range: 99 MB out instead of 85 to 91 MB, and the same 13 or 14 lessons a day on Free. The relay's variation is larger than the difference.

**Unknown:** Cloudflare's own figures for a real class. Nothing here was measured on the hosted server.

Nothing in these numbers calls for a smaller format.
