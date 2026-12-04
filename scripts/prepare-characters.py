#!/usr/bin/env python3
"""Prepare the Death Note character orbs and realm plates for the UI.

Sources stay untouched in public/deathnote/ (orbs, real alpha) and public/bg/ (realm PNGs).
Outputs: public/orbs/<id>.webp (320 px, alpha) and public/bg/realms/<id>.webp (1600 px wide).
It also measures each orb's blank face plate (where the software eyes go) and prints it,
so the eye anchors in components/orbs/characters.ts can be checked against the art.

Run: python3 scripts/prepare-characters.py [--sheet]   (Pillow in the sandbox, not the repo)
"""
import sys
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public" / "deathnote"
BG = ROOT / "public" / "bg"
OUT = ROOT / "public" / "orbs"
REALMS = BG / "realms"
OUT.mkdir(parents=True, exist_ok=True)
REALMS.mkdir(parents=True, exist_ok=True)

# id -> (source file, seed points on the face plate as fractions of the image)
ORBS = {
    "rem": ("Bandaged Rem Orb Mascot.png", [(0.50, 0.40)]),
    "soichiro": ("Chibi Detective with Golden Badge.png", [(0.50, 0.38)]),
    "misa": ("Chibi Gothic Lolita Blonde Orb.png", [(0.50, 0.48)]),
    "watari": ("Chibi Silver-Haired Butler Avatar.png", [(0.50, 0.38)]),
    "masses": ("Cracked Ghoul Orb with Tattered Shroud.png", [(0.50, 0.40)]),
    "mello": ("Faceless Blond Anime Ball with Scarred Leather Collar.png", [(0.50, 0.48)]),
    "matsuda": ("Faceless Detective Avatar with Gold Badge.png", [(0.50, 0.50)]),
    "light": ("Faceless Light Yagami Chibi Icon.png", [(0.50, 0.50)]),
    "mikami": ("Faceless Mikami in Tailored Suit.png", [(0.50, 0.48)]),
    "armonia": ("Jewel-Encrusted Golden Helm Orb.png", [(0.50, 0.46)]),
    "l": ("L’s Chibi Ball Avatar with Messy Hair.png", [(0.50, 0.52)]),
    "near": ("Near-Inspired White-Haired Pajama Avatar.png", [(0.50, 0.48)]),
    "king": ("Shinigami King Crimson Skull Emblem.png", [(0.40, 0.40), (0.60, 0.40)]),
    "sidoh": ("Sidoh_ Ivory Shell Monster Icon.png", [(0.50, 0.38)]),
    "ryuk": ("Spiky Grinning Skull Orb.png", [(0.50, 0.50)]),
    "gelus": ("Stitched Gelus Patchwork Orb.png", [(0.36, 0.45), (0.64, 0.45)]),
}

REALM_FILES = {
    "human": "Rainy Noir Rooftop with Red Apples.png",
    "investigation": "Static-Filled Surveillance Archive.png",
    "note": "Inkbound Death Note Landscape.png",
    "archive": "Candlelit Death Note Archive.png",
    "court": "Infernal Throne Beneath the Skull Pillars.png",
    "mu": "Floating Bones and Rusted Chains.png",
}

ORB_PX = 320


def plate(im: Image.Image, seeds, tol: int = 26):
    """Bounding box (fractions) of the flat region connected to the seeds: the blank face plate."""
    W, H = im.size
    small = im.resize((W // 4, H // 4), Image.BILINEAR)
    w, h = small.size
    px = small.load()
    seen = bytearray(w * h)
    xs, ys = [], []
    for sx, sy in seeds:
        x0, y0 = int(sx * w), int(sy * h)
        ref = px[x0, y0]
        q = deque([(x0, y0)])
        while q:
            x, y = q.popleft()
            if x < 0 or y < 0 or x >= w or y >= h or seen[y * w + x]:
                continue
            p = px[x, y]
            if p[3] < 200 or sum(abs(p[i] - ref[i]) for i in range(3)) > tol * 3:
                continue
            seen[y * w + x] = 1
            xs.append(x); ys.append(y)
            q.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    if not xs:
        return None
    return (min(xs) / w, min(ys) / h, (max(xs) + 1) / w, (max(ys) + 1) / h)


def main() -> None:
    sheet = "--sheet" in sys.argv
    tiles = []
    for oid, (name, seeds) in ORBS.items():
        src = SRC / name
        if not src.exists():
            print(f"MISSING {oid}: {name}")
            continue
        im = Image.open(src).convert("RGBA")
        box = plate(im, seeds)
        out = OUT / f"{oid}.webp"
        im.resize((ORB_PX, ORB_PX), Image.LANCZOS).save(out, "WEBP", quality=86, method=6)
        b = ", ".join(f"{v:.3f}" for v in box) if box else "none"
        print(f"{oid:9} plate x0,y0,x1,y1 = {b}   {out.stat().st_size // 1024} KB")
        if sheet:
            t = im.resize((300, 300), Image.LANCZOS)
            bg = Image.new("RGBA", t.size, (21, 23, 27, 255))
            bg.alpha_composite(t)
            d = ImageDraw.Draw(bg)
            if box:
                d.rectangle([box[0] * 300, box[1] * 300, box[2] * 300, box[3] * 300], outline=(60, 200, 255))
            d.text((4, 4), oid, fill=(255, 255, 255))
            tiles.append(bg)
    for rid, name in REALM_FILES.items():
        src = BG / name
        if not src.exists():
            print(f"MISSING realm {rid}: {name}")
            continue
        im = Image.open(src).convert("RGB")
        im = im.resize((1600, round(im.size[1] * 1600 / im.size[0])), Image.LANCZOS)
        # Mu (a pale void) and The Note (a pale page) would sit too bright behind bone-coloured text: dimmed to the
        # other realms' level (centre mean about 40 to 55 of 255, like the wasteland's 56)
        dim = {"mu": 0.42, "note": 0.5}.get(rid)
        if dim:
            im = Image.eval(im, lambda v, k=dim: int(v * k))
        out = REALMS / f"{rid}.webp"
        im.save(out, "WEBP", quality=80, method=6)
        print(f"realm {rid:13} {im.size[0]}x{im.size[1]}  {out.stat().st_size // 1024} KB")
    if sheet and tiles:
        cols = 4
        s = Image.new("RGBA", (cols * 300, ((len(tiles) + cols - 1) // cols) * 300))
        for i, t in enumerate(tiles):
            s.paste(t, ((i % cols) * 300, (i // cols) * 300))
        s.convert("RGB").save(ROOT / ".vitest" / "look" / "plates.png")


if __name__ == "__main__":
    main()
