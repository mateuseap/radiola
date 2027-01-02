# Raw light of the films to pictures, through the same tone curve of the app (src/scene/shaders.ts), so the film ends where the app begins.
#   blender -b --factory-startup -P scene/film.py -- IN OUT prefix exposure
import bpy, glob, os, subprocess, sys
import numpy as np
IN, OUT, pre, ex = sys.argv[sys.argv.index('--') + 1:]; os.makedirs(OUT, exist_ok=True)
A = np.array([[.842479062253094, .0423282422610123, .0423756549057051], [.0784335999999992, .878468636469772, .0784336], [.0792237451477643, .0791661274605434, .879142973793104]], 'f4')
B = np.array([[1.19687900512017, -.0528968517574562, -.0529716355144438], [-.0980208811401368, 1.15190312990417, -.0980434501171241], [-.0990297440797205, -.0989611768448433, 1.15107367264116]], 'f4')
def agx(c):
    c = np.clip((np.log2(np.maximum(c @ A, 1e-6)) + 12.47393) / 16.5, 0, 1); a = c * c; b = a * a; c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232
    l = np.maximum(c @ np.array([.2126, .7152, .0722], 'f4'), 0)[..., None] ** 1.16; c = np.maximum(c, 0) ** 1.16; return np.clip((l + 1.2 * (c - l)) @ B, 0, 1)
for f in sorted(glob.glob(f'{IN}/{pre}-*.exr')):
    i = bpy.data.images.load(f); i.colorspace_settings.name = 'Non-Color'; w, h = i.size; x = np.empty(w * h * 4, 'f4'); i.pixels.foreach_get(x); bpy.data.images.remove(i); x = agx(x.reshape(h, w, 4)[::-1, :, :3] * float(ex))
    x = x + (np.random.default_rng(1).random(x.shape[:2])[..., None] - .5) * 1.6 / 255; subprocess.run(['magick', '-size', f'{w}x{h}', '-depth', '8', 'rgb:-', '-define', 'png:compression-level=1', f'{OUT}/{os.path.basename(f)[:-4]}.png'], input=(np.clip(x, 0, 1) * 255 + .5).astype('u1').tobytes(), check=True)
print('FILM', pre, 'done')
