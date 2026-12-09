"""A second implementation of the brand checks' arithmetic, in the Python standard library.

It shares no code with src/lib/brand/ and reads the same illustrative configuration from config/brand/. Where the
engines use a formula, the oracle uses a different route when it can (a brute-force walk for clear space, the `re`
module for tokens). Two readings of one PRD by one author: agreement is a count, not a proof.
"""
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_config(root=ROOT):
    def j(name):
        with open(os.path.join(root, "config", "brand", name), encoding="utf-8") as f:
            return json.load(f)

    return {
        "brand": j("brand.json"),
        "channels": j("channels.json")["channels"],
        "palette": j("palette.json")["palette"],
    }


def ratio_bp(value, minimum):
    assert value >= 0 and minimum > 0
    return (value * 10000) // minimum


def band(ratio, warn_bp):
    if ratio >= 10000:
        return "pass"
    if ratio >= 10000 - warn_bp:
        return "warn"
    return "fail"


def size(width, cfg, channel="web_banner"):
    r = ratio_bp(width, cfg["channels"][channel]["min_logo_width_px"])
    return {"ratio_bp": r, "status": band(r, cfg["brand"]["bands"]["logo_size_warn_bp"])}


def aspect(w, h, cfg):
    m = cfg["brand"]["logo"]["master"]
    dev = (abs(w * m["h"] - h * m["w"]) * 10000) // (h * m["w"])
    b = cfg["brand"]["bands"]
    status = "pass" if dev <= b["aspect_pass_bp"] else "warn" if dev <= b["aspect_warn_bp"] else "fail"
    return {"deviation_bp": dev, "status": status}


def _area_overlap(a, b):
    """True when two rectangles share positive area. Rectangles are (x0, y0, x1, y1)."""
    return min(a[2], b[2]) > max(a[0], b[0]) and min(a[3], b[3]) > max(a[1], b[1])


def _rect(b):
    return (b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"])


def _obstacle_gap(logo, obstacle, limit=2000):
    """The largest c >= 0 such that the logo grown by c on every side has no area in common with the obstacle,
    found by walking c upward. Returns None when the two already overlap (the gap is 0 or negative)."""
    lo = _rect(logo)
    ob = _rect(obstacle)
    if _area_overlap(lo, ob):
        return None
    c = 0
    while c < limit:
        grown = (lo[0] - (c + 1), lo[1] - (c + 1), lo[2] + (c + 1), lo[3] + (c + 1))
        if _area_overlap(grown, ob):
            return c
        c += 1
    return limit


def clear_space(logo, obstacles, canvas, cfg):
    required = (logo["h"] * cfg["brand"]["logo"]["clear_space_bp"]) // 10000
    cands = [
        ("canvas_left", logo["x"]),
        ("canvas_top", logo["y"]),
        ("canvas_right", canvas["w"] - logo["x"] - logo["w"]),
        ("canvas_bottom", canvas["h"] - logo["y"] - logo["h"]),
    ]
    overlap = False
    for i, o in enumerate(obstacles):
        g = _obstacle_gap(logo, o)
        if g is None:
            overlap = True
            cands.append(("element:e%d" % i, 0))  # a stand-in: any overlap has gap <= 0
        else:
            cands.append(("element:e%d" % i, g))
    worst_label, worst = cands[0]
    for label, g in cands:
        if g < worst:
            worst_label, worst = label, g
    if required == 0:
        ratio = 10000
    elif worst <= 0:
        ratio = 0
    else:
        ratio = (worst * 10000) // required
    return {
        "required_px": required,
        "ratio_bp": ratio,
        "status": band(ratio, cfg["brand"]["bands"]["clear_space_warn_bp"]),
        "overlap": overlap,
        "worst_gap_px": None if overlap else worst,
        "worst": None if overlap else worst_label,
    }


def colors(entries, cfg):
    p = cfg["palette"]
    c = cfg["brand"]["colour"]
    total = sum(e["px"] for e in entries)
    match = near = off = noise = 0
    flagged = []
    for e in entries:
        if (e["px"] * 10000) // total < c["noise_bp"]:
            noise += e["px"]
            continue
        best = min(range(len(p)), key=lambda i: (sum((a - b) ** 2 for a, b in zip(e["rgb"], p[i]["rgb"])), i))
        d2 = sum((a - b) ** 2 for a, b in zip(e["rgb"], p[best]["rgb"]))
        if d2 <= c["match_distance"] ** 2:
            match += e["px"]
        elif d2 <= c["near_distance"] ** 2:
            near += e["px"]
            flagged.append(p[best]["id"])
        else:
            off += e["px"]
            flagged.append(p[best]["id"])
    off_bp = (off * 10000) // total
    near_bp = (near * 10000) // total
    if off_bp >= c["fail_off_bp"]:
        status, code = "fail", "PALETTE_OFF_MAJOR"
    elif off > 0:
        status, code = "warn", "PALETTE_OFF_MINOR"
    elif near > 0:
        status, code = "warn", "PALETTE_NEAR"
    else:
        status, code = "pass", "PALETTE_OK"
    return {
        "metrics": {"total_px": total, "match_px": match, "near_px": near, "off_px": off, "noise_px": noise, "off_bp": off_bp, "near_bp": near_bp},
        "status": status,
        "code": code,
        "flagged_refs": flagged,
    }


def matches(text, phrase):
    toks = [(m.start(), m.end(), m.group().lower()) for m in re.finditer(r"[A-Za-z0-9]+", text)]
    out = []
    i = 0
    n = len(phrase)
    while i + n <= len(toks):
        if [t[2] for t in toks[i : i + n]] == phrase:
            out.append({"start": toks[i][0], "end": toks[i + n - 1][1], "matched": " ".join(phrase)})
            i += n
        else:
            i += 1
    return out


def histogram(w, h, rgb):
    seen = {}
    for y in range(h):
        for x in range(w):
            k = (y * w + x) * 3
            col = (rgb[k], rgb[k + 1], rgb[k + 2])
            s = seen.setdefault(col, [0, x, y, x, y])
            s[0] += 1
            s[1], s[2] = min(s[1], x), min(s[2], y)
            s[3], s[4] = max(s[3], x), max(s[4], y)
    return [
        {"rgb": list(col), "px": s[0], "bbox": {"x": s[1], "y": s[2], "w": s[3] - s[1] + 1, "h": s[4] - s[2] + 1}}
        for col, s in sorted(seen.items())
    ]
