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
    px = lambda u, v: (at(u, v)[0] * w, at(u, v)[1] * h); (ax, ay), (bx, by) = px(.5, .5), px(.52, .45); rx, ry = px(.5325, .5)[0] - ax, px(.5, .5325)[1] - ay      # the pin stays still: it comes from the true photograph, where it mirrors the label
    X, Y = int(min(ax, bx) - rx - 4), int(min(ay, by) - ry - 4); W_, H_ = int(abs(bx - ax) + 2 * rx + 9), int(abs(by - ay) + 2 * ry + 9); round_ = lambda x, y: ('-draw', f'ellipse {x - X},{y - Y} {rx},{ry} 0,360')
    run('(', f'{PNG}/door_{cam}-000.png', '-crop', f'{W_}x{H_}+{X}+{Y}', '+repage', ')', '(', '-size', f'{W_}x{H_}', 'xc:black', '-fill', 'white', *round_(ax, ay), *round_(bx, by), '-blur', '0x0.8', ')', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', '-quality', 90, f'{F}/{cam}-pin.webp')
    run(f'{PNG}/door_{cam}-001.png', '-crop', f'{x1 - x0}x{y1 - y0}+{x0}+{y0}', '+repage', '-quality', 86, '-define', 'webp:method=6', f'{F}/{cam}-label.webp')
    small = {'wide': 1600, 'tall': 780}[cam]; run(f'{PNG}/door_{cam}-000.png', '-resize', f'{small}x', '-quality', 84, '-define', 'webp:method=6', f'{F}/{cam}.webp'); run(f'{PNG}/door_{cam}-000.png', '-quality', 80, '-define', 'webp:method=6', f'{F}/{cam}-2x.webp')
    out[cam] = {'size': [w, h], 'box': [x0, y0, x1 - x0, y1 - y0], 'pin': [X, Y, W_, H_], 'grid': g}
# the page multiplies the label by the lit paper, and the ink gives back a little light too: these numbers bring it to the photographed one
lift = [x for ch, m, c in (('R', .94, 11.2), ('G', .95, 9.3), ('B', .826, 16)) for x in ('-channel', ch, '-evaluate', 'multiply', m, '-evaluate', 'add', f'{c}%')]
run(LABEL, '-resize', '640x640', *lift, '+channel', '-quality', 88, '-define', 'webp:method=6', f'{F}/label.webp'); json.dump(out, open('site/near.json', 'w')); print('NEAR', out)
