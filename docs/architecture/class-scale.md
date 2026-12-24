# What a class costs

tUno is free, so Class Mode should stay inside the Cloudflare plan it already has. This page says how to check a change, and what the numbers were on 24 December 2026. The [December capacity assessment](../evidence/classroom-december/capacity.md) has the pilot plan and account notes.

## Check a change

Run this before and after any change to `classroom/`, to class messages or to how often a page sends something.

```sh
npm ci --prefix classroom
npm run build:official
node classroom/scale-check.mjs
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
