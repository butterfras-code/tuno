"""Aggregate winter-study.ts output. Only the Python standard library is needed."""

import json, gzip, sys, statistics as st
from collections import Counter, defaultdict
from pathlib import Path
from math import ceil

root = Path(sys.argv[1])
grid = json.loads((root / "matrix.json").read_text())


def read(key):
    with gzip.open(root / (key + ".jsonl.gz")) as f:
        games = [json.loads(line) for line in f]
    assert len(games) == grid[key]["count"] * grid[key]["rounds"]
    return games


def mean(xs):
    xs = [x for x in xs if x is not None]
    return round(sum(xs) / len(xs), 5) if xs else None


def pct(xs):
    n = mean(xs)
    return round(n * 100, 3) if n is not None else None


def spread(xs):
    xs = sorted(x for x in xs if x is not None)
    return [round(xs[ceil(len(xs) * q) - 1], 3) for q in [0.1, 0.5, 0.9]] if xs else None


def group(seats):
    qualified = [s for s in seats if any("qualified" in c for c in s["cycles"])]
    returned = [s for s in seats if any("opened" in c for c in s["cycles"])]
    return dict(
        n=len(seats),
        qualified=len(qualified),
        returned=len(returned),
        **{
            k: mean(s[k] for s in seats)
            for k in ["turns", "correct", "first", "last", "gap", "streak", "out", "spectator"]
        },
        **{
            k: pct(s[k] for s in seats)
            for k in ["late", "helped", "finalTurn", "finalSuccess", "earlyOnly"]
        },
        **{"atLeast" + str(v): pct(s["correct"] >= v for s in seats) for v in [1, 3, 5]},
        counts={
            k: sum(s[k] for s in seats)
            for k in ["late", "helped", "finalTurn", "finalSuccess", "earlyOnly"]
        },
        three=sum(s["correct"] >= 3 for s in seats),
        noSuccess=sum(s["correct"] == 0 for s in seats),
    )


def repeat(games):
    series = [games[i : i + 10] for i in range(0, len(games), 10)]
    students = []
    repeats = []
    lasts = []
    dominance = []
    initial = defaultdict(list)
    for rounds in series:
        for prev, now in zip(rounds, rounds[1:]):
            repeats.append(bool(set(prev["winners"]) & set(now["winners"])))
            lasts.append(
                any(x["last"] and y["last"] for x, y in zip(prev["d"]["teams"], now["d"]["teams"]))
            )
        dominance.append(max(Counter(t for r in rounds for t in r["winners"]).values()))
        for s in zip(*(r["students"] for r in rounds)):
            assert len({(x["name"], x["group"], x["npm"], x["patience"]) for x in s}) == 1
            students.append(s)
            for x in s:
                initial[x["start"]].append(x)
    return dict(
        n=len(students),
        win3=pct(any(x["win"] for x in s[:3]) for s in students),
        sameTeam=pct(repeats),
        sameLast=pct(lasts),
        topWins=mean(dominance),
        studentRepeat=pct(a["win"] and b["win"] for s in students for a, b in zip(s, s[1:]) if a["win"]),
        studentLast=pct(
            a["d"]["teams"][x["team"]]["last"] and b["d"]["teams"][y["team"]]["last"]
            for rounds in series
            for a, b in zip(rounds, rounds[1:])
            for x, y in zip(a["students"], b["students"])
            if a["d"]["teams"][x["team"]]["last"]
        ),
        weakerRange=mean(
            max(x["turns"] for x in s) - min(x["turns"] for x in s) for s in students if s[0]["group"] == 0
        ),
        starts={k: group(v) for k, v in initial.items()},
        wins={n: Counter(sum(x["win"] for x in s[:n]) for s in students) for n in [5, 10]},
    )


def summary(key, games):
    orig = key.startswith("Original")
    checks = [r["five" if orig else "checkpoint"] for r in games]
    counts = Counter()
    for c in checks:
        counts.update({k: v for k, v in c["counts"].items() if type(v) == int})
    turns = counts["turns"]
    d = dict(
        n=len(games),
        wait=spread(t / 1000 for c in checks for t in c["transitions"]["competitive"]["completed"]),
        success3=mean(c["counts"]["successAt"][1] / c["counts"]["n"] for c in checks),
        back=counts["back"] / counts["early"] if counts["early"] else None,
        counts=counts,
        duration=(
            spread(r["duration"] / 1000 for r in games if r["duration"])
            if orig
            else spread(r["until"] / 1000 for r in games)
        ),
        expired=100 * sum(c["summary"]["missed"] + c["summary"]["slow"] for c in checks) / turns,
        five=pct(c["summary"]["finished"] for c in checks),
        **{
            k: mean(c["summary"][k] for c in checks)
            for k in ["attemptRate", "correctRate", "triggers", "watching", "away"]
        },
    )
    if orig:
        return d
    seats = [s for r in games for s in r["students"]]
    for k, pred in dict(
        all=lambda s: True,
        weak=lambda s: s["group"] == 0,
        developing=lambda s: s["group"] == 1,
        lowPatience=lambda s: s["patience"] < 60,
        earlyExit=lambda s: s["out"] != None and s["out"] < 180000,
        returner=lambda s: any("opened" in c for c in s["cycles"]),
        stranded=lambda s: any("qualified" in c and "opened" not in c for c in s["cycles"]),
    ).items():
        g = [s for s in seats if pred(s)]
        d[k] = {
            label: group([s for s in g if val is None or s["win"] == val])
            for label, val in [("lost", False), ("won", True), ("both", None)]
        }
    teams = [(t, u) for r in games for t, u in zip(r["teams"], r["d"]["teams"])]
    winners = [u for t, u in teams if u["win"]]
    d.update(
        behindHalf=pct(w["behindHalf"] for w in winners),
        behindMinute=pct(w["behindMinute"] for w in winners),
        deficit=spread(w["deficit"] for w in winners),
        lastToTop=pct(u["topHalf"] for t, u in teams if u["lastHalf"]),
        buildWin=pct(w["buildLeader"] for w in winners),
        changes=mean(len(r["d"]["changes"]) for r in games),
        tied=pct(len(r["winners"]) > 1 for r in games),
        margin=spread(r["d"]["margin"] for r in games),
        lead=spread(r["d"]["finalLead"] / 1000 for r in games if r["d"]["finalLead"] != None),
        certain=spread(
            (r["until"] - r["d"]["certainty"]) / 1000 for r in games if r["d"]["certainty"] != None
        ),
        lateChange=pct(bool(r["d"]["lateChanges"]) for r in games),
        two=mean(r["d"]["two"] / 1000 for r in games),
        duel=mean(r["d"]["duel"] / 1000 for r in games),
        prolonged=pct(r["d"]["duel"] >= 30000 for r in games),
        early=pct(r["until"] < 240000 for r in games),
        outcome=Counter(r["outcome"] for r in games),
        spent=mean(t["spent"] for t, u in teams),
        bonus=sum(t["bonus"] for t, u in teams) / max(1, sum(t["score"] for t, u in teams)),
        size={
            n: pct(u["win"] for t, u in teams if t["size"] == n) for n in set(t["size"] for t, u in teams)
        },
        fastest=pct(
            r["teams"].index(max(r["teams"], key=lambda t: t["npm"])) in r["winners"] for r in games
        ),
        topShare=mean(
            max(s["correct"] for s in r["students"] if s["team"] == i) / r["teams"][i]["correct"]
            for r in games
            for i in r["winners"]
            if r["teams"][i]["correct"]
        ),
        sizeMix={
            f"{n}-{band}": dict(
                n=len(sub),
                win=pct(u["win"] for u in sub),
                comeback=pct(u["behindHalf"] for u in sub if u["win"]),
            )
            for n in set(t["size"] for t, u in teams)
            for band in ["lower", "higher"]
            if (sub := [u for t, u in teams if t["size"] == n and (t["npm"] >= 21) == (band == "higher")])
        },
    )
    bins = defaultdict(Counter)
    for r in games:
        for turn, i, at, res, bpm, v in r["turns"]:
            b = bins[(int(at // 60000) + 1, bpm, r["students"][i]["group"])]
            b["turns"] += 1
            b["correct"] += v == 1
            b["timeout"] += v == -1
    d["tempo"] = [dict(minute=m, bpm=b, group=g, **v) for (m, b, g), v in bins.items()]
    return d


def paired(key, base, other):
    assert [x["seed"] for x in base] == [x["seed"] for x in other]
    pairs = [(x, y) for a, b in zip(base, other) for x, y in zip(a["students"], b["students"])]
    assert all(x["name"] == y["name"] and x["npm"] == y["npm"] for x, y in pairs)
    direct = key in ["Relay-Streak", "Relay-Double30", "Relay-Double60", "Relay-Practice"]
    if direct:
        for a, b in zip(base, other):
            assert a["turns"] == b["turns"]
            scores = [0] * 6
            streak = [0] * 6
            bonus = [0] * 6
            for _, i, at, _, _, v in a["turns"]:
                j = a["students"][i]["team"]
                if v == 1:
                    scores[j] += 1
                    streak[j] += 1
                    bonus[j] += int(
                        (key == "Relay-Streak" and streak[j] % 5 == 0 and bonus[j] < 5)
                        or (key == "Relay-Double30" and at >= 270000)
                        or (key == "Relay-Double60" and at >= 240000)
                    )
                else:
                    streak[j] = 0
            if key == "Relay-Practice":
                bonus = [t["bonus"] for t in b["teams"]]
            assert [x + y for x, y in zip(scores, bonus)] == [t["score"] for t in b["teams"]]
    return dict(
        mode="same openings rescored" if direct else "rerun",
        changed=sum(a["winners"] != b["winners"] for a, b in zip(base, other)),
        more=pct(x["correct"] < y["correct"] for x, y in pairs),
        fewer=pct(x["correct"] > y["correct"] for x, y in pairs),
        flip=pct(x["win"] != y["win"] for x, y in pairs),
        weakDelta=mean(y["correct"] - x["correct"] for x, y in pairs if x["group"] == 0),
    )


if __name__ == "__main__":
    output = {}
    repeated = {}
    pairedResults = {}
    for k in grid:
        print(k, flush=True)
        rows = read(k)
        if "repeat" in k:
            repeated[k] = repeat(rows)
        else:
            output[k] = summary(k, rows)
    for f, variants in [
        ("Relay", ["Double30", "Double60", "Streak", "Practice", "Hybrid-main50", "faster"]),
        ("Hybrid", ["ten", "noCarry"]),
        ("Survival", ["five", "promise"]),
    ]:
        base = read(f + "-main50")
        for suffix in variants + ["balanced", "ceiling"]:
            other = suffix if "-" in suffix else f + "-" + suffix
            pairedResults[f + " vs " + other] = paired(other, base, read(other))
    for file, data in [("summary", output), ("repeated", repeated), ("pairs", pairedResults)]:
        (root / (file + ".json")).write_text(json.dumps(data, indent=1))
    examples = {}
    for k in ["Relay", "Survival", "Hybrid"]:
        examples[k] = [
            {name: v for name, v in r.items() if name != "checkpoint"} for r in read(k + "-main50")[:10]
        ]
    data = dict(examples=examples, summary=output, repeated=repeated, pairs=pairedResults)
    template = Path(__file__).with_name("winter-review.html").read_text()
    (root.parent / "Compare.html").write_text(
        template.replace("WINTER_PAYLOAD", json.dumps(data, separators=(",", ":")).replace("<", "\\u003c"))
    )
    # Remove early points from the final scoring rule without changing any answers.
    scoreChecks = {}
    for label, seconds in [("Double30", 30), ("Double60", 60)]:
        games = read("Relay-" + label)
        different = early = total = 0
        for r in games:
            late = [0] * 6
            for _, i, at, _, _, answer in r["turns"]:
                if answer != 1:
                    continue
                if at >= (300 - seconds) * 1000:
                    late[r["students"][i]["team"]] += 2
                    total += 2
                else:
                    early += 1
                    total += 1
            different += [i for i, n in enumerate(late) if n == max(late)] != r["winners"]
        scoreChecks[label] = dict(earlyPointShare=early / total, changedRemovingEarly=different)
    (root / "early.json").write_text(json.dumps(scoreChecks, indent=2))
