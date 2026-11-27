# Turns a studio portrait into a carved-marble relief: a height map (head-and-shoulders
# volume plus facial detail) and a marble albedo. Inputs/outputs are paths on argv.
import sys
import numpy as np
from PIL import Image, ImageFilter

src, out_dir = sys.argv[1], sys.argv[2]
im = Image.open(src).convert("RGB")
a = np.asarray(im).astype(np.float32) / 255.0
H, W, _ = a.shape

# The background is a soft grey gradient: flood it in from the top and side edges over
# low-saturation mid-grey pixels (the white shirt can't be reached: the suit and neck
# enclose it). Done at a third of the size, then scaled back.
small = im.resize((W // 3, H // 3), Image.LANCZOS)
s = np.asarray(small).astype(np.float32) / 255.0
mx, mn = s.max(axis=2), s.min(axis=2)
sat = (mx - mn) / np.maximum(mx, 1e-3)
lum = 0.2126 * s[..., 0] + 0.7152 * s[..., 1] + 0.0722 * s[..., 2]
cand = (sat < 0.1) & (lum > 0.45) & (lum < 0.93)
seed = np.zeros_like(cand)
seed[0, :] = seed[:, 0] = seed[:, -1] = True
bgm = seed & cand
for _ in range(2000):
    grown = bgm.copy()
    grown[1:, :] |= bgm[:-1, :]
    grown[:-1, :] |= bgm[1:, :]
    grown[:, 1:] |= bgm[:, :-1]
    grown[:, :-1] |= bgm[:, 1:]
    grown &= cand
    if (grown == bgm).all():
        break
    bgm = grown
person = (~bgm).astype(np.uint8) * 255
m_img = Image.fromarray(person).resize((W, H), Image.BILINEAR).filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(2))
mask = np.asarray(m_img).astype(np.float32) / 255.0
mask = np.clip((mask - 0.35) / 0.3, 0, 1)
# Crop: from just above the hair to the upper chest, centred on the head.
rows = np.where(mask.max(axis=1) > 0.5)[0]
top = max(0, rows[0] - 30)
head_cols = np.where(mask[top : top + int(H * 0.35)].max(axis=0) > 0.5)[0]
cx = int(head_cols.mean())
ch = int(H * 0.78)
cw = int(ch * 0.8)
x0 = int(np.clip(cx - cw // 2, 0, W - cw))
box = (x0, top, x0 + cw, min(H, top + ch))
OW, OH = 512, 640
crop = lambda arr: np.asarray(Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).crop(box).resize((OW, OH), Image.LANCZOS)).astype(np.float32) / 255.0
rgb = crop(a)
mk = crop(mask)
if mk.ndim == 3:
    mk = mk[..., 0]

# The chest between the shoulders is all figure (the white shirt can read as backdrop).
for yy in range(int(OH * 0.66), OH):
    xs = np.where(mk[yy] > 0.5)[0]
    if xs.size:
        mk[yy, xs[0] : xs[-1] + 1] = 1.0

L = 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]
blur = lambda arr, r: np.asarray(Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255.0

# Volume: the silhouette, softened many times over, reads as a rounded head and shoulders.
dome = mk.copy()
for r in (6, 12, 24, 36):
    dome = 0.5 * dome + 0.5 * blur(dome, r)
dome = dome * mk
dome = dome / max(dome.max(), 1e-3)
# Detail: frontal light means bright ~ forward (nose, cheekbones, brow), dark ~ recessed
# (eye sockets, under the nose); and the fine strands of hair as texture.
mid = blur(L, 4.5)
fine = L - blur(L, 5)
height = dome * 0.8 + (mid - mid[mk > 0.5].mean()) * 0.24 * mk + fine * 0.04 * mk
# The figure stands out of a rough stone ground.
ground = 0.02 * (blur(np.random.default_rng(3).random((OH, OW)).astype(np.float32), 6) - 0.5)
height = np.where(mk > 0.02, height, 0) + ground
height = (height - height.min()) / (height.max() - height.min())
Image.fromarray((height * 255).astype(np.uint8)).save(f"{out_dir}/god-height.png", optimize=True)

# Marble: pale, faintly veined; the photo survives only as a soft shading hint.
rng = np.random.default_rng(7)
veins = blur(rng.random((OH, OW)).astype(np.float32), 10)
veins = np.abs(np.sin((veins * 18 + np.linspace(0, 6, OW)[None, :] * 0.4) * np.pi)) ** 8
marble = np.stack([0.88, 0.86, 0.81]) * (0.92 + 0.08 * veins[..., None]) - 0.06 * veins[..., None]
shade = 0.9 + 0.13 * (blur(L, 2.5) - 0.35)
fig = marble * np.clip(shade, 0.62, 1.06)[..., None]
stone = np.stack([0.55, 0.56, 0.52]) * (0.85 + 0.3 * blur(rng.random((OH, OW)).astype(np.float32), 3))[..., None]
albedo = fig * mk[..., None] + stone * (1 - mk[..., None])
Image.fromarray((np.clip(albedo, 0, 1) * 255).astype(np.uint8)).save(f"{out_dir}/god-albedo.jpg", quality=84, optimize=True)
print("ok", box, OW, OH)
