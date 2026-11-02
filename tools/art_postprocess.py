#!/usr/bin/env python3
"""Turns an AI-generated image into game-ready transparent PNG(s) at the "generate at" size.

  tools/cache/venv/bin/python tools/art_postprocess.py RAW.jpg icons/res-steps --size 16x16
  tools/cache/venv/bin/python tools/art_postprocess.py RAW.jpg tiles/bramble-closed,tiles/bramble-open --size 16x16
  tools/cache/venv/bin/python tools/art_postprocess.py RAW.jpg scenes/meadow --size 256x96 --scale 4 --opaque

The art stays at 8x the cell size (16x16 -> 128x128, 24x24 -> 192x192, ...), saved under its
own name in assets/park/ (no suffix). Reducing to the in-game size is a later, manual step.

- The AI image must have a flat magenta (#ff00ff) background: it is removed by flooding inwards
  from the corners (so magenta-like pixels inside the art survive) and a thin pink halo along the
  edge is cleaned. Alpha ends fully on/off: no semi-transparent edges.
- Several comma-separated outputs = one sheet with that many cells side by side (states or
  variants of one object). They are cut with a SHARED scale, so sizes stay consistent.
- --opaque is for backdrops: no background removal, the image is cover-cropped to the size.
- A preview on dark blue (the UI colour) goes to tools/cache/preview/.
Needs Pillow + numpy (tools/cache/venv, git-ignored).
"""
import argparse
import os

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
PREVIEW_DIR = os.path.join(ROOT, "tools", "cache", "preview")


def remove_background(img: Image.Image, tolerance: int) -> Image.Image:
    """Makes the flat background transparent, flooding inwards from the four corners."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    for corner in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        ImageDraw.floodfill(rgba, corner, (0, 0, 0, 0), thresh=tolerance)
    px = np.array(rgba)
    clear = px[..., 3] == 0
    # JPEG leaves a pink halo on the edge: clear magenta-ish pixels within 2 px of the background.
    near = clear.copy()
    for _ in range(2):
        grown = near.copy()
        grown[1:, :] |= near[:-1, :]
        grown[:-1, :] |= near[1:, :]
        grown[:, 1:] |= near[:, :-1]
        grown[:, :-1] |= near[:, 1:]
        near = grown
    r, g, b = (px[..., i].astype(int) for i in range(3))
    halo = near & (r - g > 60) & (b - g > 40)
    px[halo | clear] = 0
    return Image.fromarray(px, "RGBA")


def hard_alpha(img: Image.Image) -> Image.Image:
    """Alpha fully on or off, and no colour left under transparent pixels."""
    px = np.array(img)
    opaque = px[..., 3] >= 128
    px[..., 3] = np.where(opaque, 255, 0)
    px[~opaque] = 0
    return Image.fromarray(px, "RGBA")


def cut_cells(art: Image.Image, count: int, cell_w: int, cell_h: int, align: str, margin: int) -> list[Image.Image]:
    """Crops to the artwork, scales it once to fit `count` cells, then cuts the cells."""
    box = art.getbbox()
    if not box:
        raise SystemExit("nothing left after removing the background: check the source image")
    art = art.crop(box)
    part_w = art.width / count
    scale = min((cell_w - 2 * margin) / part_w, (cell_h - 2 * margin) / art.height)
    art = art.resize((max(count, round(art.width * scale)), max(1, round(art.height * scale))), Image.LANCZOS)
    slot = art.width / count
    cells = []
    for i in range(count):
        part = art.crop((round(i * slot), 0, round((i + 1) * slot), art.height))
        cell = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
        x = (cell_w - part.width) // 2
        y = cell_h - margin - part.height if align == "bottom" else (cell_h - part.height) // 2
        cell.paste(part, (x, y))
        cells.append(hard_alpha(cell))
    return cells


def cover(img: Image.Image, w: int, h: int) -> Image.Image:
    """Scales and center-crops to exactly w x h (backdrops)."""
    img = img.convert("RGBA")
    scale = max(w / img.width, h / img.height)
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    x, y = (img.width - w) // 2, (img.height - h) // 2
    return img.crop((x, y, x + w, y + h))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", help="raw image from the AI tool")
    ap.add_argument("out", help="path(s) under assets/park without extension; comma separated for a sheet")
    ap.add_argument("--size", default="16x16", help="ONE cell in art pixels (default 16x16)")
    ap.add_argument("--scale", type=int, default=8, help="generate-at factor (default 8; scene backdrops use 4)")
    ap.add_argument("--align", choices=["center", "bottom"], default="center", help="bottom for props that stand on the ground")
    ap.add_argument("--tolerance", type=int, default=90, help="background colour tolerance (default 90)")
    ap.add_argument("--opaque", action="store_true", help="backdrop: keep the background")
    args = ap.parse_args()

    names = [n.strip() for n in args.out.split(",") if n.strip()]
    cw, ch = (int(v) * args.scale for v in args.size.lower().split("x"))
    src = Image.open(args.src)
    if args.opaque:
        cells = [cover(src, cw, ch)]
    else:
        cells = cut_cells(remove_background(src, args.tolerance), len(names), cw, ch, args.align, margin=args.scale)

    os.makedirs(PREVIEW_DIR, exist_ok=True)
    for name, cell in zip(names, cells):
        dest = os.path.normpath(os.path.join(ROOT, "assets", "park", name + ".png"))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        cell.save(dest, optimize=True)
        bg = Image.new("RGBA", cell.size, (44, 81, 159, 255))
        bg.alpha_composite(cell)
        bg.save(os.path.join(PREVIEW_DIR, os.path.basename(name) + "-preview.png"))
        print(f"saved {os.path.relpath(dest, ROOT)} ({cell.width}x{cell.height})")


if __name__ == "__main__":
    main()
