"""Writes the generated oracle cases and the oracle's answers.

    python3 -I tools/gen_cases.py --seed 20261208 --count 2000 [--out DIR]

The cases and the answers are committed under fixtures/generated/. CI regenerates both and fails on a difference.
Six kinds in rotation: size, aspect, clear, color, text, hist. The count is a choice, not a coverage claim.
"""
import argparse
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import oracle  # noqa: E402

WORDS = ["risk", "free", "guaranteed", "terms", "apply", "a", "the", "x1", "café", "-", "!", "...", "mug", "NEW", "Risk"]
PHRASES = [["risk", "free"], ["guaranteed"], ["terms", "apply"], ["a", "the"]]
KINDS = ["size", "aspect", "clear", "color", "text", "hist"]


def rect(r, maxw, maxh, minside=20, maxside=250):
    w = r.randint(minside, maxside)
    h = r.randint(minside, min(maxside, maxh))
    return {"x": r.randint(0, maxw - w), "y": r.randint(0, maxh - h), "w": w, "h": h}


def make(i, kind, r, cfg):
    if kind == "size":
        return {"width": r.choice([r.randint(60, 180), r.randint(100, 130), r.randint(1, 400)])}
    if kind == "aspect":
        w = r.randint(40, 400)
        h = max(1, (w * 100) // 400 + r.randint(-6, 6))
        return {"w": w, "h": h}
    if kind == "clear":
        logo = rect(r, 1000, 500, 40, 220)
        obs = [rect(r, 1000, 500, 10, 200) for _ in range(r.randint(0, 3))]
        if r.random() < 0.6:  # push obstacles near the logo so gaps are small
            obs = [dict(o, x=min(1000 - o["w"], max(0, logo["x"] + logo["w"] + r.randint(-30, 60))), y=min(500 - o["h"], max(0, logo["y"] + r.randint(-40, 40)))) for o in obs]
        return {"canvas": {"w": 1000, "h": 500}, "logo": logo, "obstacles": obs}
    if kind == "color":
        w, h = r.randint(10, 40), r.randint(10, 40)
        total = w * h
        k = r.randint(1, 5)
        cuts = sorted(r.sample(range(1, total), k - 1)) if k > 1 else []
        parts = [b - a for a, b in zip([0] + cuts, cuts + [total])]
        entries = []
        for px in parts:
            if r.random() < 0.55:
                base = r.choice(cfg["palette"])["rgb"]
                spread = r.choice([0, 6, 12, 13, 25, 31, 60])
                rgb = [max(0, min(255, c + r.randint(-spread, spread))) for c in base]
            else:
                rgb = [r.randint(0, 255) for _ in range(3)]
            entries.append({"rgb": rgb, "px": px})
        return {"raster": {"w": w, "h": h}, "entries": entries}
    if kind == "text":
        return {"text": " ".join(r.choice(WORDS) + r.choice(["", "", ",", ". "]) for _ in range(r.randint(0, 14))), "phrase": r.choice(PHRASES)}
    if kind == "hist":
        w, h = r.randint(1, 6), r.randint(1, 6)
        pool = [[r.randint(0, 255) for _ in range(3)] for _ in range(r.randint(1, 4))]
        rgb = [v for _ in range(w * h) for v in r.choice(pool)]
        return {"w": w, "h": h, "rgb": rgb}
    raise ValueError(kind)


def answer(kind, inp, cfg):
    if kind == "size":
        return oracle.size(inp["width"], cfg)
    if kind == "aspect":
        return oracle.aspect(inp["w"], inp["h"], cfg)
    if kind == "clear":
        return oracle.clear_space(inp["logo"], inp["obstacles"], inp["canvas"], cfg)
    if kind == "color":
        return oracle.colors(inp["entries"], cfg)
    if kind == "text":
        return {"matches": oracle.matches(inp["text"], inp["phrase"])}
    if kind == "hist":
        return {"entries": oracle.histogram(inp["w"], inp["h"], inp["rgb"])}
    raise ValueError(kind)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=20261208)
    ap.add_argument("--count", type=int, default=2000)
    ap.add_argument("--out", default=os.path.join(oracle.ROOT, "fixtures", "generated"))
    a = ap.parse_args()
    cfg = oracle.load_config()
    r = random.Random(a.seed)
    cases, expected = [], {}
    for i in range(a.count):
        kind = KINDS[i % len(KINDS)]
        cid = "G-%04d" % (i + 1)
        inp = make(i, kind, r, cfg)
        cases.append({"id": cid, "kind": kind, "input": inp})
        expected[cid] = answer(kind, inp, cfg)
    os.makedirs(a.out, exist_ok=True)
    dump = lambda o: json.dumps(o, sort_keys=True, separators=(",", ":"), ensure_ascii=True) + "\n"
    with open(os.path.join(a.out, "cases.json"), "w") as f:
        f.write(dump({"seed": a.seed, "count": a.count, "cases": cases}))
    with open(os.path.join(a.out, "expected.json"), "w") as f:
        f.write(dump({"seed": a.seed, "count": a.count, "expected": expected}))
    print("gen_cases: seed %d, %d cases (%s) written to %s" % (a.seed, a.count, ", ".join(KINDS), a.out))


if __name__ == "__main__":
    main()
