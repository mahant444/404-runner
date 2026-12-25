#!/usr/bin/env python3
"""404 Runner AAA app icon generator. Sunset Vice gradient, bold 404 with
golden vada-ring zero, RUNNER pill, skyline + speed lines.
Outputs: master 1024, Play 512, legacy mipmaps, adaptive fg/bg layers."""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, os

ROOT = os.path.expanduser("~/workspace/404-runner-apk")
APP = os.path.join(ROOT, "app")
BLACK = "/usr/share/fonts/truetype/noto/NotoSans-Black.ttf"
XBOLD = "/usr/share/fonts/truetype/noto/NotoSans-ExtraBold.ttf"
S = 1024

def lerp(a, b, t): return tuple(int(a[i] + (b[i]-a[i])*t) for i in range(3))

def gradient(size=S):
    top, mid, bot = (26, 8, 64), (148, 20, 110), (255, 122, 26)
    img = Image.new("RGB", (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / size
        c = lerp(top, mid, t*2) if t < .5 else lerp(mid, bot, (t-.5)*2)
        d.line([(0, y), (size, y)], fill=c)
    return img

def draw_scene(img, safe=0):
    """safe = inset px for adaptive-icon safe zone (content scaled inside)."""
    d = ImageDraw.Draw(img, "RGBA")
    # sun disc with retro stripes
    cx, cy, r = S//2, 430, 300
    sun = Image.new("RGBA", (S, S), (0, 0, 0, 0)); sd = ImageDraw.Draw(sun)
    for i in range(r*2):
        t = i/(r*2); sd.line([(cx-r, cy-r+i), (cx+r, cy-r+i)],
                              fill=lerp((255, 214, 64), (255, 72, 120), t)+(255,))
    mask = Image.new("L", (S, S), 0); ImageDraw.Draw(mask).ellipse([cx-r, cy-r, cx+r, cy+r], fill=255)
    md = ImageDraw.Draw(mask)
    for i, yy in enumerate(range(cy+40, cy+r, 46)):  # stripe gaps widen downward
        md.rectangle([cx-r, yy, cx+r, yy+6+i*5], fill=0)
    img.paste(sun, (0, 0), mask)
    d = ImageDraw.Draw(img, "RGBA")
    # speed lines
    for (x, y, ln, w, a) in [(60,300,190,16,150),(40,380,260,20,190),(80,470,150,14,120),
                              (S-250,300,190,16,150),(S-300,380,260,20,190),(S-230,470,150,14,120)]:
        d.rounded_rectangle([x, y, x+ln, y+w], w//2, fill=(255, 255, 255, a))
    # skyline silhouette
    base = S
    buildings = [(0,300,120),(110,420,90),(190,260,110),(290,470,80),(360,330,120),
                 (470,520,90),(550,300,110),(650,450,85),(725,280,115),(830,410,95),(915,320,109)]
    for x, h, w in buildings:
        d.rectangle([x, base-h, x+w, base], fill=(16, 6, 38, 255))
    for x, h, w in buildings:  # lit windows
        for wy in range(base-h+28, base-24, 44):
            for wx in range(x+16, x+w-18, 34):
                if (wx*7+wy*13) % 5 < 2:
                    d.rectangle([wx, wy, wx+13, wy+18], fill=(255, 205, 80, 235))
    # ground glow line
    d.rectangle([0, S-14, S, S], fill=(255, 190, 60, 255))
    return img

def draw_text(img):
    d = ImageDraw.Draw(img, "RGBA")
    f404 = ImageFont.truetype(BLACK, 400)
    # measure "4", vada ring, "4" as one unit
    w4 = d.textlength("4", font=f404)
    ring = 300; gap = 6
    total = w4*2 + ring + gap*2
    x = (S-total)/2; y = 235
    # shadow / outline pass
    for dx, dy, col in [(0,16,(20,4,44,255))]:
        d.text((x+dx, y+dy), "4", font=f404, fill=col, stroke_width=26, stroke_fill=col)
        d.text((x+w4+ring+gap*2+dx, y+dy), "4", font=f404, fill=col, stroke_width=26, stroke_fill=col)
    d.text((x, y), "4", font=f404, fill=(255,255,255,255), stroke_width=18, stroke_fill=(24,6,52,255))
    d.text((x+w4+ring+gap*2, y), "4", font=f404, fill=(255,255,255,255), stroke_width=18, stroke_fill=(24,6,52,255))
    # golden vada ring as the 0
    rx, ry = x+w4+gap, y+72
    d.ellipse([rx-10, ry+12, rx+ring+10, ry+ring+22], fill=(20,4,44,255))
    for i in range(28, 0, -1):  # radial-ish gold shading
        t = i/28
        d.ellipse([rx+ring/2-ring/2*t, ry+ring/2-ring/2*t, rx+ring/2+ring/2*t, ry+ring/2+ring/2*t],
                  fill=lerp((255,226,120),(196,106,18),t)+(255,))
    d.ellipse([rx, ry, rx+ring, ry+ring], outline=(24,6,52,255), width=16)
    hole = 118
    d.ellipse([rx+ring/2-hole/2, ry+ring/2-hole/2, rx+ring/2+hole/2, ry+ring/2+hole/2],
              fill=(120,24,96,255), outline=(146,72,16,255), width=14)
    for ang in range(0, 360, 24):  # vada texture dots
        px = rx+ring/2+math.cos(math.radians(ang))*ring*0.36
        py = ry+ring/2+math.sin(math.radians(ang))*ring*0.36
        d.ellipse([px-9, py-9, px+9, py+9], fill=(160,84,20,200))
    # RUNNER pill
    fpill = ImageFont.truetype(XBOLD, 118)
    tw = d.textlength("RUNNER", font=fpill)
    px, py, pw, ph = (S-tw-150)/2, 700, tw+150, 168
    d.rounded_rectangle([px, py+12, px+pw, py+ph+12], 84, fill=(20,4,44,255))
    d.rounded_rectangle([px, py, px+pw, py+ph], 84, fill=(255,190,40,255), outline=(24,6,52,255), width=12)
    d.text(((S-tw)/2, py+18), "RUNNER", font=fpill, fill=(30,8,56,255))
    return img

# --- master (full-bleed square, Play Store + preview) ---
master = draw_text(draw_scene(gradient()))
os.makedirs(os.path.join(ROOT, "icon"), exist_ok=True)
master.save(os.path.join(ROOT, "icon", "ic_launcher_master_1024.png"))
master.resize((512, 512), Image.LANCZOS).save(os.path.join(ROOT, "icon", "play_store_512.png"))

# --- legacy mipmaps (rounded-corner masked) ---
def rounded(img, rad_ratio=0.22):
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, img.size[0], img.size[1]],
                                        int(img.size[0]*rad_ratio), fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0)); out.paste(img, (0, 0), m); return out

def circle(img):
    m = Image.new("L", img.size, 0)
    ImageDraw.Draw(m).ellipse([0, 0, img.size[0], img.size[1]], fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0)); out.paste(img, (0, 0), m); return out

for dpi, px in [("mdpi",48),("hdpi",72),("xhdpi",96),("xxhdpi",144),("xxxhdpi",192)]:
    folder = os.path.join(APP, "res", f"mipmap-{dpi}"); os.makedirs(folder, exist_ok=True)
    small = master.resize((px, px), Image.LANCZOS)
    rounded(small).save(os.path.join(folder, "ic_launcher.png"))
    circle(small).save(os.path.join(folder, "ic_launcher_round.png"))

# --- adaptive icon layers (432dp canvas; content inside 66% safe zone) ---
bg = draw_scene(gradient())
fg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
content = draw_text(Image.new("RGBA", (S, S), (0, 0, 0, 0)))
inner = int(S*0.72)
fg.paste(content.resize((inner, inner), Image.LANCZOS), ((S-inner)//2, (S-inner)//2-30))
for name, layer in [("ic_launcher_background", bg), ("ic_launcher_foreground", fg)]:
    folder = os.path.join(APP, "res", "drawable-xxxhdpi"); os.makedirs(folder, exist_ok=True)
    layer.resize((432, 432), Image.LANCZOS).save(os.path.join(folder, name + ".png"))
    layer.save(os.path.join(ROOT, "icon", name + "_1024.png"))

anydpi = os.path.join(APP, "res", "mipmap-anydpi-v26"); os.makedirs(anydpi, exist_ok=True)
xml = ('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon '
       'xmlns:android="http://schemas.android.com/apk/res/android">\n'
       '    <background android:drawable="@drawable/ic_launcher_background"/>\n'
       '    <foreground android:drawable="@drawable/ic_launcher_foreground"/>\n'
       '</adaptive-icon>\n')
for f in ("ic_launcher.xml", "ic_launcher_round.xml"):
    open(os.path.join(anydpi, f), "w").write(xml)
print("icon assets written")
