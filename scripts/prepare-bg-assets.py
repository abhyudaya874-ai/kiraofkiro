#!/usr/bin/env python3
"""Prepare the four Bone Wasteland background assets for the UI skin.

Sources live untouched in bg/images/; outputs are written to public/bg/ as WebP.
Run: python3 scripts/prepare-bg-assets.py   (needs Pillow in the sandbox, not the repo)
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "bg" / "images"
OUT = ROOT / "public" / "bg"
OUT.mkdir(parents=True, exist_ok=True)

NEAR_BLACK = (18, 20, 23)  # #121417-ish: the slab tone the spine fades into


def save(im: Image.Image, name: str, quality: int = 82) -> None:
    p = OUT / name
    im.save(p, "WEBP", quality=quality)
    print(f"{name}: {im.size[0]}x{im.size[1]}  {p.stat().st_size // 1024} KB")


# a) main-wasteland.webp: the stormlit wasteland, full frame.
waste = Image.open(SRC / "Stormlit_Bone_Wasteland.png").convert("RGB")
save(waste, "main-wasteland.webp")

# b) sidebar-spine-tile.webp: the chained curved spine. The source already has
# real alpha (corners transparent), so no background extraction is needed.
# Crop the tight content bbox (claw tips ~x163 to nubs ~x549), downscale to
# ~100px wide for a 2x render, then stack on a vertically flipped copy so the
# tile repeats seamlessly at both joints.
spine = Image.open(SRC / "Chained_Curved_Bone_Spine.png").convert("RGBA")
strip = spine.crop((160, 0, 552, spine.size[1]))  # 392 x 2172
strip = strip.resize((100, round(strip.size[1] * 100 / strip.size[0])), Image.LANCZOS)
tile = Image.new("RGBA", (strip.size[0], strip.size[1] * 2))
tile.paste(strip, (0, 0))
tile.paste(strip.transpose(Image.FLIP_TOP_BOTTOM), (0, strip.size[1]))
save(tile, "sidebar-spine-tile.webp", quality=85)

# Fringe check: composite the tile over near-black and over bone; any leftover
# white halo shows up on the dark half.
chk = Image.new("RGBA", (tile.size[0] * 2, tile.size[1]))
chk.paste(Image.new("RGBA", tile.size, (21, 23, 27, 255)), (0, 0))
chk.paste(Image.new("RGBA", tile.size, (217, 206, 186, 255)), (tile.size[0], 0))
chk.alpha_composite(tile, (0, 0))
chk.alpha_composite(tile, (tile.size[0], 0))
chk.resize((chk.size[0] // 2, chk.size[1] // 2)).save("/tmp/tile_fringe_check.png")

# c) sidebar-slab.webp: the quiet dark left ~70% of the spine wallpaper (hairline
# cracks, bone pile bottom-left), used with background-size: cover.
wall = Image.open(SRC / "Gothic_Bone_Spine_Wallpaper.png").convert("RGB")
SW, SH = wall.size
slab = wall.crop((0, 0, int(SW * 0.70), SH))
save(slab, "sidebar-slab.webp")

# d) input-frame.webp: transparent frame cropped to its solid bounding box.
# Solid (>250 alpha) box is x 24..1512, y 113..881 of the 1536x1024 canvas;
# caps/chains reach y~301 and x~186/1348 at the top tips, so crop the whole
# alpha bbox minus the faint bottom shadow (which CSS provides instead).
frame = Image.open(SRC / "ultrapals_input_frame_transparent_v2.png").convert("RGBA")
crop = frame.crop((13, 111, 1522, 885))  # 1509 x 774
save(crop, "input-frame.webp")
# 9-slice cuts in this crop (source px): caps are ~180px wide; the top caps plus
# their dangling chains need ~195px; bottom caps ~130px.
print("border-image-slice for input-frame.webp: 195 180 130 180")
