#!/usr/bin/env python3
"""Prepare the four Bone Wasteland background assets for the UI skin.

Sources live untouched in bg/images/; outputs are written to public/bg/ as WebP.
Run: python3 scripts/prepare-bg-assets.py   (needs Pillow in the sandbox, not the repo)
"""
from pathlib import Path
from PIL import Image, ImageFilter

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

# d) input-frame.webp: the frame with a TRANSPARENT interior. The mockup fills
# the box with a soft charcoal gradient, lighter than the frame's baked
# near-black (#07090a), so the interior is flood-filled out to the bone border
# and cleared. Rusted chains are spared: they are brighter and red-leaning, and
# nothing inside a chain link touches the enclosed fill.
frame = Image.open(SRC / "ultrapals_input_frame_transparent_v2.png").convert("RGBA")
FW, FH = frame.size
fp = frame.load()
FILL = (7, 9, 10)  # baked interior #07090a


def flat_dark(p):
    r, g, b, a = p
    hi, lo = max(r, g, b), min(r, g, b)
    return a > 120 and hi < 48 and (hi - lo) < 16


# flood from the centre over the flat fill; stops at bone (bright) and at
# anything saturated (rust chain edges).
mask = bytearray(FW * FH)
q = [(FW // 2, FH // 2)]
while q:
    x, y = q.pop()
    if x < 0 or y < 0 or x >= FW or y >= FH or mask[y * FW + x]:
        continue
    if not flat_dark(fp[x, y]):
        continue
    mask[y * FW + x] = 1
    q.append((x + 1, y)); q.append((x - 1, y)); q.append((x, y + 1)); q.append((x, y - 1))

maskimg = Image.frombytes("L", (FW, FH), bytes(v * 255 for v in mask))
new_a = Image.composite(Image.new("L", (FW, FH), 0), frame.getchannel("A"), maskimg)
new_a = new_a.filter(ImageFilter.GaussianBlur(1.0))  # 1px feather at the cut
frame.putalpha(new_a)

# defringe: semi-transparent edge pixels hold dark premix; unmix against the fill
fp = frame.load()
for y in range(FH):
    for x in range(FW):
        r, g, b, a = fp[x, y]
        if 30 <= a < 250:
            t = a / 255
            fp[x, y] = (
                min(255, round((r - (1 - t) * FILL[0]) / t)),
                min(255, round((g - (1 - t) * FILL[1]) / t)),
                min(255, round((b - (1 - t) * FILL[2]) / t)),
                a,
            )


# The straight lines are only ~5px in the source, but each edge slice is 130-195
# px tall/wide, so the rendered line came out ~1.2px — too thin vs the mockup's
# ~3px. Stretch each line's band ~2.3x toward the (now transparent) interior,
# outer edge anchored, staying between the corner caps.
def stretch_band(img, box, k, side):
    x0, y0, x1, y1 = box
    band = img.crop((x0, y0, x1, y1))
    if side == "top":
        img.paste(band.resize((x1 - x0, round((y1 - y0) * k)), Image.LANCZOS), (x0, y0))
    elif side == "bottom":
        band = band.resize((x1 - x0, round((y1 - y0) * k)), Image.LANCZOS)
        img.paste(band, (x0, y1 - band.size[1]))
    elif side == "left":
        img.paste(band.resize((round((x1 - x0) * k), y1 - y0), Image.LANCZOS), (x0, y0))
    else:
        band = band.resize((round((x1 - x0) * k), y1 - y0), Image.LANCZOS)
        img.paste(band, (x1 - band.size[0], y0))


BANDS = ((210, 121, 1320, 128, 2.4, "top"), (210, 852, 1320, 881, 2.2, "bottom"),
         (28, 200, 36, 640, 2.4, "left"), (1497, 200, 1506, 640, 2.6, "right"))
for x0, y0, x1, y1, k, side in BANDS:
    stretch_band(frame, (x0, y0, x1, y1), k, side)
# Stretching resamples the dark surroundings into a semi-alpha haze on the
# interior side; clear it so only the opaque bone of the line remains.
fp = frame.load()
for y in range(FH):
    for x in range(FW):
        r, g, b, a = fp[x, y]
        if 0 < a < 230 and max(r, g, b) < 90:
            fp[x, y] = (r, g, b, 0)

crop = frame.crop((13, 111, 1522, 885))  # 1509 x 774
save(crop, "input-frame.webp")
# Composite check over bone and near-black: a black rim or a hole in the bone
# would show on the wrong half.
chk = Image.new("RGBA", (crop.size[0], crop.size[1]))
chk.paste(Image.new("RGBA", (crop.size[0] // 2, crop.size[1]), (217, 206, 186, 255)), (0, 0))
chk.paste(Image.new("RGBA", (crop.size[0] - crop.size[0] // 2, crop.size[1]), (21, 23, 27, 255)), (crop.size[0] // 2, 0))
chk.alpha_composite(crop)
chk.resize((chk.size[0] // 3, chk.size[1] // 3)).save("/tmp/frame_check.png")
# 9-slice cuts in this crop (source px): caps are ~180px wide; the top caps plus
# their dangling chains need ~195px; bottom caps ~130px.
print("border-image-slice for input-frame.webp: 195 180 130 180")
