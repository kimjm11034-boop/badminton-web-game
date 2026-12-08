# usage: python tools/extend-park-sky.py lobby/park/park-mobile[-season].webp lobby/park/park-mobile-full[-season].webp
# Taller portrait park art: the 1024x1536 picture keeps its full width at the bottom and the evening sky is continued
# upward (768 px), so a phone can show the whole park (every building) by fitting the width.
import sys, numpy as np
from PIL import Image, ImageFilter
src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
H, W, _ = im.shape; EXT = 768
top = im[:24].mean(0)                                   # colour of each column just under the top edge
top = np.asarray(Image.fromarray(top[None].astype(np.uint8)).resize((W, 1)).filter(ImageFilter.GaussianBlur(40)))[0].astype(np.float32)
top = np.asarray(Image.fromarray(np.repeat(top[None], 4, 0).astype(np.uint8)).filter(ImageFilter.GaussianBlur(60)))[0].astype(np.float32)
# slope of the sky over the first 200 rows, continued upward and eased toward a deeper night colour
lower = im[180:220].mean((0, 1)); upper = im[:24].mean((0, 1)); deep = upper * .55 + np.array([4, 2, 18])
t = np.linspace(1, 0, EXT)[:, None, None]               # 1 at the very top, 0 at the seam
ease = t ** 1.4
sky = top[None] * (1 - ease) + (deep[None, None] + (upper - lower)[None, None] * .3) * ease
rng = np.random.default_rng(3); sky += rng.normal(0, 1.2, sky.shape)
out_im = np.concatenate([sky, im], 0)
# soft seam: blend the first 90 rows of the picture with the continued sky
F = 90; w = np.linspace(1, 0, F)[:, None, None] ** 2
out_im[EXT:EXT + F] = out_im[EXT:EXT + F] * (1 - w) + top[None] * w
Image.fromarray(out_im.clip(0, 255).astype(np.uint8)).save(out, quality=86, method=6)
print(out, out_im.shape)
