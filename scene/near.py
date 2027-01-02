# The first picture of the page: the record up close. Takes what film.py made of the job `door` and writes the photograph in two sizes, the lit paper
# under the label, the label itself, and where it goes (site/near.json), so the page can turn it.
#   python3 scene/near.py PNG_DIR RAW_DIR LABEL.png
import json, subprocess, sys
PNG, RAW, LABEL = sys.argv[1:]; F = 'site/film'; out = {}
run = lambda *a: subprocess.run(['magick', *map(str, a)], check=True)
size = lambda f: [int(n) for n in subprocess.run(['magick', 'identify', '-format', '%w %h', f], check=True, capture_output=True, text=True).stdout.split()]
for cam in ('wide', 'tall'):
    g = json.load(open(f'{RAW}/door_{cam}.json'))['grid']; w, h = size(f'{PNG}/door_{cam}-000.png')
    at = lambda u, v: ((g[0] * u + g[1] * v + g[2]) / (g[6] * u + g[7] * v + 1), (g[3] * u + g[4] * v + g[5]) / (g[6] * u + g[7] * v + 1))
    c = [at(u, v) for u in (0, 1) for v in (0, 1)]; x0, x1, y0, y1 = (int(f(p[i] for p in c) * s) for i, f, s in ((0, min, w), (0, max, w), (1, min, h), (1, max, h)))
    run(f'{PNG}/door_{cam}-001.png', '-crop', f'{x1 - x0}x{y1 - y0}+{x0}+{y0}', '+repage', '-quality', 86, '-define', 'webp:method=6', f'{F}/{cam}-label.webp')
    small = {'wide': 1600, 'tall': 780}[cam]; run(f'{PNG}/door_{cam}-000.png', '-resize', f'{small}x', '-quality', 84, '-define', 'webp:method=6', f'{F}/{cam}.webp'); run(f'{PNG}/door_{cam}-000.png', '-quality', 80, '-define', 'webp:method=6', f'{F}/{cam}-2x.webp')
    out[cam] = {'size': [w, h], 'box': [x0, y0, x1 - x0, y1 - y0], 'grid': g}
run(LABEL, '-resize', '640x640', '-quality', 88, '-define', 'webp:method=6', f'{F}/label.webp'); json.dump(out, open('site/near.json', 'w')); print('NEAR', out)
