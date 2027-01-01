# Turns the raw light of radiola.py into pictures a page can load.
#   blender -b --factory-startup -P scene/pack.py -- PLATES OUT [wide] [tall]
# A light is stored as (light / scale) ^ (1 / 2.2). The scales go to scene.json, with the light that falls on the wall behind the words.
import bpy, json, os, subprocess, sys
import numpy as np
SRC, OUT, *CAMS = sys.argv[sys.argv.index('--') + 1:]; CAMS = CAMS or ['wide', 'tall']; os.makedirs(OUT, exist_ok=True)
LUM = np.array([.2126, .7152, .0722], 'f4'); enc = lambda v: np.clip(v, 0, 1) ** (1 / 2.2)

def load(p):
    i = bpy.data.images.load(f'{SRC}/{p}.exr'); i.colorspace_settings.name = 'Non-Color'; w, h = i.size; a = np.empty(w * h * 4, 'f4'); i.pixels.foreach_get(a); bpy.data.images.remove(i)
    return a.reshape(h, w, 4)[::-1]
def save(name, a, q=88, lossless=False):
    a = (np.clip(a, 0, 1) * 255 + .5).astype('u1'); h, w = a.shape[:2]
    args = ['-define', 'webp:lossless=true'] if lossless else ['-quality', str(q), '-define', 'webp:method=6', '-define', 'webp:use-sharp-yuv=1']
    subprocess.run(['magick', '-size', f'{w}x{h}', '-depth', '8', 'rgb:-', *args, f'{OUT}/{name}.webp'], input=a.tobytes(), check=True)
    print('PACK', name, w, h, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')

d = json.load(open(f'{SRC}/scene.json')); old = f'{OUT}/scene.json'
if os.path.exists(old):
    for k, v in json.load(open(old)).items():
        if isinstance(v, dict) and 'scale' in v and k not in CAMS: d[k] = v
for cam in CAMS:
    c = d[cam]; W, H = c['size']; c['scale'] = {}; c['words'] = {}
    glass = load(f'{cam}-mask')[..., 1]
    for lg in d['lights']:
        a = load(f'{cam}-{lg}')[..., :3]; s = float(min(np.percentile(a[glass < .01], 99.97) if lg == 'dial' else np.percentile(a, 99.7), 2.2)); c['scale'][lg] = round(s, 5)
        save(f'{cam}-{lg}', enc(a / s), 90); save(f'{cam}-empty-{lg}', enc(load(f'{cam}-empty-{lg}')[..., :3] / s), 88); save(f'{cam}-off-{lg}', enc(load(f'{cam}-off-{lg}')[..., :3] / s), 88)
        x0, y0, x1, y1 = {'wide': (.34, .10, .53, .40), 'tall': (.10, .10, .90, .36), 'hero': (.06, .16, .44, .62)}[cam]
        c['words'][lg] = [round(float(v), 5) for v in a[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)].reshape(-1, 3).mean(0)]
    save(f'{cam}-mask', load(f'{cam}-mask')[..., :3], lossless=False, q=96)
    # the arm: how much light it gives back under three lights (it is metal, so grey is enough), where it is, and its shadow
    n = d['arm']['frames']; cols = 7; rows = -(-n // cols); first = load(f'arm/{cam}-sky-body-00'); h, w = first.shape[:2]; body = np.zeros((rows * h, cols * w, 3), 'f4'); rest = np.ones_like(body); rest[..., 0] = 0; c['arm'] = {'cell': [w, h], 'cols': cols, 'rows': rows, 'scale': []}
    for ch, lg in enumerate(('sky', 'sun1', 'lamp')):
        none = load(f'arm/{cam}-{lg}-none-00')[..., :3] @ LUM; L = []
        for i in range(n):
            y, x = i // cols * h, i % cols * w; b = load(f'arm/{cam}-{lg}-body-{i:02d}'); al = b[..., 3]; v = np.where(al > .02, b[..., :3] @ LUM / np.maximum(al, .02), 0); k = (al > .02).astype('f4')
            for _ in range(3):        # colour past the edge, so a soft edge never shows a dark line
                sv = sum(np.roll(v * k, r, ax) for r in (-1, 1) for ax in (0, 1)); sk = sum(np.roll(k, r, ax) for r in (-1, 1) for ax in (0, 1)); v = np.where(k > 0, v, sv / np.maximum(sk, 1e-6)); k = np.maximum(k, (sk > 0).astype('f4'))
            body[y:y + h, x:x + w, ch] = v; L.append(v[al > .5])
            if ch == 0: rest[y:y + h, x:x + w, 0] = al
            else: sh = load(f'arm/{cam}-{lg}-shadow-{i:02d}')[..., :3] @ LUM; r = np.clip((sh + .004) / (none + .004), 0, 1); rest[y:y + h, x:x + w, ch] = np.where(r > .955, 1, r)
        s = float(np.percentile(np.concatenate(L), 99)); c['arm']['scale'].append(round(s, 5)); body[..., ch] = enc(body[..., ch] / s)
    save(f'{cam}-arm', body, 88); save(f'{cam}-arm-shadow', rest, 90)
json.dump(d, open(old, 'w'), separators=(',', ':')); print('PACK done', json.dumps({k: d[k]['scale'] for k in CAMS}))
