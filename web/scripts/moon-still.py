"""Light the real moon once, as a still: the opening's moon (`moon-hero-*` in public/images).

Usage, from the repo root:
  node scripts/gen-moon-texture.mjs 1400 <bake.png>
  uv run --no-project --with numpy --with pillow python web/scripts/moon-still.py <bake.png> <out.png>
  web/scripts/export-photo.sh <out.png> moon-hero 480 800 1400

The formula and its constants are `web/src/components/moon-canvas.tsx`'s, so this moon and the ones
the page draws live are the same moon; change them together. It is a still because the opening is
larger than the 576px texture the live moons share, and because it must not wait for WebGL. 1400px is
about all the detail NASA's 4096px map holds across the near side.

The phase is the evening of the 10th of a 30-day month (`eveningPhase` in `web/src/lib/moon.ts`).
Outside the disc the limb's colour runs on, so the page can cut the circle itself and stay sharp.
"""
import sys

import numpy as np
from PIL import Image

DAY, LENGTH, CRESCENT_LEAD = 10, 30, 2
BRIGHTNESS = 0.85  # the orbit at rest (`AT_REST` in orbit.tsx)
RELIEF_RANGE = 0.5
# The one departure from the live moon: the bake exaggerates slopes for a 576px disc, and at this size,
# where a pixel holds one slope and not the mean of several, that left hard black specks and a notched
# limb. So the relief is eased, and let go in the last of the disc before the limb.
RELIEF_EASE = 0.6
EXPOSURE_KNEE = 2
ALBEDO_CONTRAST = 1.35
SUNLIGHT = 1.5
EARTHSHINE = 0.045
DAWN = 0.012
MOONLIGHT = (0xFF, 0xF6, 0xE1)
MOON_NIGHT = (0x12, 0x16, 0x1D)


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def enc(c):
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)


src, out = sys.argv[1], sys.argv[2]
texture = np.asarray(Image.open(src).convert('RGB'), np.float64) / 255
size = texture.shape[0]

phase = (DAY - 1 + CRESCENT_LEAD) / LENGTH % 1
illumination = (1 - np.cos(2 * np.pi * phase)) / 2
sun_z = 2 * illumination - 1
sun_x = np.sqrt(max(0, 1 - sun_z**2)) * (1 if phase <= 0.5 else -1)

axis = (np.arange(size) + 0.5) / size * 2 - 1
x, y = np.meshgrid(axis, axis)
r = np.hypot(x, y)
# Past the limb the sphere is not defined, so the limb is repeated.
inside = np.where(r > 0.999, 0.999 / r, 1)
x, y = x * inside, y * inside
z = np.sqrt(np.maximum(1 - x**2 - y**2, 0))

fade = np.clip(z / 0.4, 0, 1)
relief = 2 * RELIEF_RANGE * RELIEF_EASE * fade * fade * (3 - 2 * fade)
albedo = lin(texture[..., 0]) ** ALBEDO_CONTRAST
nx = x + (texture[..., 1] - 0.5) * relief
nz = z + (texture[..., 2] - 0.5) * relief
mu0 = nx * sun_x + nz * sun_z
mu = np.maximum(nz, 0.02)
lit = np.maximum(mu0, 0) + DAWN * np.log1p(np.exp(-np.abs(mu0) / DAWN))
s = np.clip((x * sun_x + z * sun_z + 0.12) / 0.14, 0, 1)
lit *= s * s * (3 - 2 * s)
law = 2 * lit / (lit + mu)
day = (1 - np.exp(-EXPOSURE_KNEE * law)) / (1 - np.exp(-EXPOSURE_KNEE))

moonlight = lin(np.array(MOONLIGHT) / 255)
shade = lin(np.array(MOON_NIGHT) / 255)
ashen = moonlight * np.array([0.72, 0.86, 1.0]) * EARTHSHINE * (1 - illumination) ** 2
color = shade + albedo[..., None] * (ashen + moonlight * day[..., None] * BRIGHTNESS * SUNLIGHT)
Image.fromarray((np.clip(enc(color), 0, 1) * 255 + 0.5).astype(np.uint8)).save(out)
print(f'{out}: {size}px, {illumination:.0%} lit')
