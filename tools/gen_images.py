"""Draws the small synthetic image fixtures with the Python standard library (zlib and struct), no seed needed
because nothing is random: every pixel is stated in fixtures/images/grids.json.

    python3 -I tools/gen_images.py [--out DIR]

The PNGs are renderings of the golden cases' pixel grids (HG-01) and colour bands (CP-05, CP-06, FS-01). A vitest
decodes each one and compares its histogram with the golden expected values. PNG bytes may differ between zlib
versions; the decoded pixels may not, so only the pixels are checked.
"""
import argparse
import json
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def chunk(tag, data):
    body = tag + data
    return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)


def png(w, h, rgb_flat):
    raw = b"".join(b"\x00" + bytes(rgb_flat[y * w * 3 : (y + 1) * w * 3]) for y in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def pixels(spec):
    w, h = spec["w"], spec["h"]
    if "rgb" in spec:
        return list(spec["rgb"])
    flat = []
    for y in range(h):
        band = next(b for b in spec["bands"] if b["y0"] <= y < b["y1"])
        flat.extend(band["rgb"] * w)
    return flat


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "fixtures", "images"))
    a = ap.parse_args()
    with open(os.path.join(ROOT, "fixtures", "images", "grids.json"), encoding="utf-8") as f:
        specs = json.load(f)["images"]
    os.makedirs(a.out, exist_ok=True)
    for s in specs:
        with open(os.path.join(a.out, s["file"]), "wb") as f:
            f.write(png(s["w"], s["h"], pixels(s)))
    print("gen_images: wrote %d PNG files to %s" % (len(specs), a.out))


if __name__ == "__main__":
    main()
