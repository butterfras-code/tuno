# Before-and-after review guide

A local page that puts two versions of tUno side by side. Each change gets its steps, sample, questions and answer buttons. **Send feedback** delivers the answers to the T3 thread that built it.

[Review rounds](../../docs/agents/review-rounds.md) is the workflow. This page is the tool. Run it on the computer that holds the T3 thread, or feedback cannot reach it.

## Make one

From the tUno folder, on the branch with the changes committed, after `npm ci`:

```sh
npm run review -- new clock-and-buddies     # once
npm run review -- build clock-and-buddies   # before, and your latest commit
# fill in "items" in the review.json it named
npm run review -- check clock-and-buddies   # opens every entry and reports what fails
npm run review -- start clock-and-buddies   # prints the links and keeps running
```

- **Before** is where the branch left `origin/dev`. Use `--before <commit>` for another one.
- Feedback goes to the thread that ran `new`. Use `--thread <id>` for another one. With none, it is only saved.
- `start` uses ports 7790 to 7794. Pass `--port` to run a second guide.
- The microphone works at the `localhost` link only.
- The guide runs from this checkout until `stop`, also after the agent's turn ends. Keep the checkout until then. It needs starting again after a restart of the computer.

Reviews are kept in `~/.local/share/tuno-review/<name>`, outside this public repository, because answers and samples are private. Set `TUNO_REVIEW_HOME` to use another place. Nothing deletes them. A review with class items takes about 1 GB, and `class/` can be removed once it is finished.

## review.json

The running guide reads it again on every request.

```json
{
  "title": "Clock and buddies", "summary": "One line about this round", "round": 1,
  "thread": "set by new", "before": { "commit": "set by build" }, "after": { "commit": "set by build" },
  "items": [{
    "id": "TUNODEVELO-206", "group": "Quick fixes", "title": "The clock’s numbers sit over the date",
    "url": "https://app.plane.so/…", "builtBy": "Opus",
    "changed": ["What is different"], "try": ["Steps, in order"], "untested": ["What nobody has checked"],
    "path": "/board/", "size": "chromebook",
    "seed": { "localStorage": { "key": "value" }, "boards": [{ "name": "Period 1", "board": {} }] },
    "shots": [{ "label": "Laptop", "before": "206-before.png", "after": "206-after.png" }],
    "questions": [{ "id": "center", "ask": "Which should be centered?", "options": ["The numbers (built)", "The colon"], "suggested": "The numbers (built)" }],
    "response": ["What changed because of the last feedback"], "again": true
  }]
}
```

- Only `id`, `title` and the round are required. Any stable `id` works when there is no Plane item.
- `size` is `classroom`, `chromebook`, `tablet`, `phone`, `phone-landscape` or `fold8-cover`.
- `seed` resets the sample each time a side opens. `board` is a valid board from [the board model](../../src/board/model.ts), and it must be valid in the before version too. Leave `seed` out for pages that need none.
- `shots` are files in `shots/`: png, jpg, webp, webm or mp4. Add `"live": false` to show only those, such as when the page does not exist in the before version.
- `"live": true` opens the item on a real class server, for Class Mode. `build` prepares it when an item has this, or with `--class`.
- `again` asks for a new answer on an item that was already accepted.

## Screenshots and pictures

- Paste or drop a screenshot into either notes box, or press **Add a screenshot**. The files are kept in `pasted/`, and the feedback names each one by its full path. Removing one takes it out of the feedback and leaves the file.
- **Download these pictures** saves what the Pictures view shows as a zip: both versions, or only the one being shown.

Never edit `feedback.json`, `sent/` or `pasted/`. The guide writes them.

## Next round

1. Commit the changes and run `build <name> --after HEAD`. It refuses while there are answers that have not been sent, because somebody is still reviewing. The version it replaces stays in `after.last/`.
2. In `review.json`, raise `round`, fill in `response`, and set `again` on accepted items that changed. Take out old `response` and `again` lines.
3. Run `check`, try the steps, and run `start` again.

## Check the tool

`node --test tests/studio-review.test.mjs`. Then make a small review, answer it in a browser and send it.

Browsers pause parts of the preview that are scrolled out of view, so a script that clicks there times out although a person's click works. Scroll it into view first.
