# The room, built and lit by this script. Every light is white and rendered alone: the app adds and tints them live.
#   blender -b --factory-startup -P scene/radiola.py -- ASSETS OUT job...      (jobs: see the end of the file)
import bpy, math, json, os, sys, random
from mathutils import Vector, Matrix
from bpy_extras.object_utils import world_to_camera_view

A, OUT, *JOBS = sys.argv[sys.argv.index('--') + 1:]
Q = os.environ.get('Q', 'draft')  # draft or final
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
random.seed(7)

# ---------- small tools
def link(o, parent=None):
    S.collection.objects.link(o)
    if parent: o.parent = parent
    return o

def mat(name, color=(.8, .8, .8), rough=.5, metal=0, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m

def tex(m, path, data=False, scale=(1, 1, 1), rot=(0, 0, 0), box=True, coord='Object', loc=(0, 0, 0)):
    t = m.node_tree; c = t.nodes.new('ShaderNodeTexCoord'); p = t.nodes.new('ShaderNodeMapping'); i = t.nodes.new('ShaderNodeTexImage')
    i.image = bpy.data.images.load(path, check_existing=True)
    if data: i.image.colorspace_settings.name = 'Non-Color'
    if box: i.projection = 'BOX'; i.projection_blend = .02
    p.inputs['Scale'].default_value = scale; p.inputs['Rotation'].default_value = rot; p.inputs['Location'].default_value = loc
    t.links.new(c.outputs[coord], p.inputs[0]); t.links.new(p.outputs[0], i.inputs[0])
    return i

def wood(name, asset, scale, rot, tint=(1, 1, 1), gamma=1.0, rough=(.28, .5), bump=.15, loc=(0, 0, 0)):
    m = mat(name); t = m.node_tree; b = t.nodes['Principled BSDF']; d = f'{A}/{asset}/textures/{asset}_'
    c = tex(m, d + 'diff_4k.jpg', scale=scale, rot=rot, loc=loc)
    g = t.nodes.new('ShaderNodeGamma'); g.inputs[1].default_value = gamma
    x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs['Factor'].default_value = 1; x.inputs['B'].default_value = (*tint, 1)
    hs = t.nodes.new('ShaderNodeHueSaturation'); hs.inputs['Hue'].default_value = float(os.environ.get('HUE', .509)); hs.inputs['Saturation'].default_value = float(os.environ.get('SAT', .80)); hs.inputs['Value'].default_value = 1.0
    t.links.new(c.outputs[0], g.inputs[0]); t.links.new(g.outputs[0], hs.inputs['Color']); t.links.new(hs.outputs[0], x.inputs['A']); t.links.new(x.outputs['Result'], b.inputs['Base Color'])
    a = tex(m, d + 'arm_4k.jpg', True, scale, rot, loc=loc); s = t.nodes.new('ShaderNodeSeparateColor'); r = t.nodes.new('ShaderNodeMapRange')
    r.inputs['To Min'].default_value, r.inputs['To Max'].default_value = rough
    t.links.new(a.outputs[0], s.inputs[0]); t.links.new(s.outputs[1], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Roughness'])
    u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .0006
    t.links.new(c.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value = .25; b.inputs['Coat Roughness'].default_value = .22
    return m

def smooth(o, angle=35):
    for p in o.data.polygons: p.use_smooth = True
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.shade_auto_smooth(angle=math.radians(angle)); o.select_set(False)

def box(name, size, at, m, bevel=.002, parent=None, seg=3):
    me = bpy.data.meshes.new(name); x, y, z = [s / 2 for s in size]
    me.from_pydata([(a * x, b * y, c * z) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)], [],
                   [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
    o = link(bpy.data.objects.new(name, me), parent); o.location = at; me.materials.append(m)
    if bevel:
        v = o.modifiers.new('b', 'BEVEL'); v.width = bevel; v.segments = seg; v.harden_normals = False
        smooth(o)
    return o

def lathe(name, profile, at, m, steps=128, parent=None, angle=35):
    vs, fs, n = [], [], len(profile)
    for k in range(steps):
        a = 2 * math.pi * k / steps
        vs += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for k in range(steps):
        for j in range(n - 1):
            a, b = k * n + j, ((k + 1) % steps) * n + j
            fs.append((a, b, b + 1, a + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.materials.append(m)
    o = link(bpy.data.objects.new(name, me), parent); o.location = at
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-6); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False)
    smooth(o, angle); return o

def tube(name, pts, r, m, parent=None, at=(0, 0, 0), res=24):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 8; c.resolution_u = res; c.use_fill_caps = True
    s = c.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for b, p in zip(s.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    c.materials.append(m); o = link(bpy.data.objects.new(name, c), parent); o.location = at; return o

def plate(name, w, h, r, thick, at, m, parent=None, rot=(0, 0, 0), bevel=.0012, hole=None):
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = thick / 2; c.bevel_depth = bevel; c.bevel_resolution = 4; c.resolution_u = 16
    def ring(w, h, r):
        s = c.splines.new('BEZIER'); k = r * .5523; x, y = w / 2, h / 2; P = []
        for cx, cy, a in ((x - r, y - r, 0), (-x + r, y - r, 90), (-x + r, -y + r, 180), (x - r, -y + r, 270)):
            e = lambda a: Vector((math.cos(math.radians(a)), math.sin(math.radians(a)), 0)); o = Vector((cx, cy, 0))
            P += [(o + e(a) * r, 'in', e(a + 90) * k), (o + e(a + 90) * r, 'out', e(a) * k)]
        s.bezier_points.add(len(P) - 1)
        for b, (co, side, t) in zip(s.bezier_points, P):
            b.handle_left_type = b.handle_right_type = 'FREE'; b.co = co
            b.handle_right = co + t if side == 'in' else co; b.handle_left = co + t if side == 'out' else co
        s.use_cyclic_u = True
    ring(w, h, r)
    if hole: ring(*hole)
    c.materials.append(m); o = link(bpy.data.objects.new(name, c), parent); o.location = at; o.rotation_euler = rot; return o

# ---------- measures, in metres. The wall is y = 0 and the room is on the side of negative y.
W, D, H, LEG = 1.14, .46, .375, .21
TOP = LEG + H
Y = -.05 - D / 2                       # middle of the cabinet
FRONT = Y - D / 2
T = .02                                # boards
DISC = Vector((-.165, Y - .012, TOP + .0335)); R, LABEL = .1505, .0525
PIVOT = Vector((DISC.x + .196, DISC.y + .098, TOP + .012)); ARM = .2215
SLEEVE = .315

# ---------- materials
jaca = dict(asset='rosewood_veneer_02', tint=(.60, .54, .48), gamma=1.33)
w_h = wood('wood across', scale=(1.05, 1.05, 1.05), rot=(0, math.radians(90), math.radians(90)), **jaca)
w_top = wood('wood top', scale=(1.05, 1.05, 1.05), rot=(0, 0, math.radians(90)), loc=(.3, .1, 0), **jaca)
w_v = wood('wood up', scale=(1.05, 1.05, 1.05), rot=(0, 0, 0), **jaca)
inside = mat('inside', (.030, .016, .010), .6)
brass = mat('brass', (.90, .66, .34), .30, 1); steel = mat('steel', (.78, .78, .78), .16, 1); satin = mat('satin', (.62, .62, .62), .34, 1)
cream = mat('enamel', (.78, .69, .53), .32, Coat_Weight=.5, Coat_Roughness=.12); bake = mat('bakelite', (.74, .63, .45), .25, Coat_Weight=.6, Coat_Roughness=.08)
black = mat('black', (.012, .012, .012), .42); paper = mat('paper', (.8, .8, .8), .55); white = mat('ceramic', (.80, .74, .64), .28, Coat_Weight=.4, Coat_Roughness=.1)

def plaster():
    m = mat('plaster', (.72, .72, .72), .85); t = m.node_tree; b = t.nodes['Principled BSDF']; d = f'{A}/painted_plaster_wall/textures/painted_plaster_wall_'
    c = tex(m, d + 'diff_4k.jpg', scale=(.55,) * 3); n = tex(m, d + 'nor_gl_4k.jpg', True, (.55,) * 3)
    bw = t.nodes.new('ShaderNodeRGBToBW'); r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .18; r.inputs['From Max'].default_value = .62; r.inputs['To Min'].default_value = .60; r.inputs['To Max'].default_value = .80
    t.links.new(c.outputs[0], bw.inputs[0]); t.links.new(bw.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color'])
    u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = .35; u.inputs['Distance'].default_value = .004
    t.links.new(bw.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal']); return m

def vinyl():
    m = mat('vinyl', (.006, .006, .007), .2, Specular_IOR_Level=.62); t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Anisotropic'].default_value = .88
    tg = t.nodes.new('ShaderNodeTangent'); tg.direction_type = 'RADIAL'; tg.axis = 'Z'; t.links.new(tg.outputs[0], b.inputs['Tangent'])
    c = t.nodes.new('ShaderNodeTexCoord'); l = t.nodes.new('ShaderNodeVectorMath'); l.operation = 'LENGTH'; s = t.nodes.new('ShaderNodeVectorMath'); s.operation = 'MULTIPLY'; s.inputs[1].default_value = (1, 1, 0)
    t.links.new(c.outputs['Object'], s.inputs[0]); t.links.new(s.outputs[0], l.inputs[0])
    n = t.nodes.new('ShaderNodeTexNoise'); n.noise_dimensions = '1D'; n.inputs['Scale'].default_value = 900; n.inputs['Detail'].default_value = 3
    t.links.new(l.outputs['Value'], n.inputs['W']); r = t.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value = .16; r.inputs['To Max'].default_value = .36
    t.links.new(n.outputs[0], r.inputs[0])
    gaps = t.nodes.new('ShaderNodeValToRGB'); e = gaps.color_ramp.elements; e[0].position = 0; e[0].color = (0, 0, 0, 1); e[1].position = 1; e[1].color = (0, 0, 0, 1)
    for g in (.067, .083, .0985, .1125, .1275, .1385):                       # the silence between songs shines more
        for p, v in ((g - .0005, 0), (g - .0002, 1), (g + .0002, 1), (g + .0005, 0)): k = e.new(p / .16); k.color = (v, v, v, 1)
    dv = t.nodes.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = .16; t.links.new(l.outputs['Value'], dv.inputs[0]); t.links.new(dv.outputs[0], gaps.inputs[0])
    mx = t.nodes.new('ShaderNodeMix'); mx.inputs['B'].default_value = .07; t.links.new(gaps.outputs[0], mx.inputs['Factor']); t.links.new(r.outputs[0], mx.inputs['A']); t.links.new(mx.outputs['Result'], b.inputs['Roughness'])
    return m

def cane():                            # palhinha: pairs across and down, singles on both diagonals, over and under
    import numpy as np
    N, cells = 2048, 24; P = N / cells; y, x = np.mgrid[0:N, 0:N].astype('f4')
    hgt = np.zeros((N, N), 'f4'); w = P * .105
    def strip(d, over):
        nonlocal hgt
        a = np.clip(1 - (d / w) ** 2, 0, 1); on = d < w; h = .35 + .4 * np.sqrt(a) + .25 * over; hgt = np.where(on & (h > hgt), h, hgt)
    wrap = lambda v, p: np.abs((v + p / 2) % p - p / 2)
    wave = lambda v: .5 + .5 * np.sin(2 * np.pi * v / P)
    for o in (-.15, .15):
        strip(wrap(y - P * (.5 + o), P), wave(x + P * (o > 0) / 2)); strip(wrap(x - P * (.5 + o), P), wave(y + P * (o < 0) / 2 + P / 4))
    strip(wrap(x + y, P) / math.sqrt(2), .2 + .3 * wave(x * 2)); strip(wrap(x - y, P) / math.sqrt(2), .2 + .3 * wave(x * 2 + P / 2))
    fib = np.random.default_rng(3).normal(0, 1, (N, N)).astype('f4'); fib = (fib + np.roll(fib, 1, 0) + np.roll(fib, 1, 1)) / 3
    im = bpy.data.images.new('cane', N, N, alpha=False, float_buffer=True); im.colorspace_settings.name = 'Non-Color'
    px = np.ones((N, N, 4), 'f4'); px[..., 0] = hgt; px[..., 1] = (hgt > 0); px[..., 2] = np.clip(.5 + .12 * fib, 0, 1); im.pixels.foreach_set(px.ravel()); im.update()
    m = mat('cane', (.62, .42, .21), .5); t = m.node_tree; b = t.nodes['Principled BSDF']; c = t.nodes.new('ShaderNodeTexCoord'); p = t.nodes.new('ShaderNodeMapping'); i = t.nodes.new('ShaderNodeTexImage'); i.image = im
    p.inputs['Rotation'].default_value = (math.radians(90), 0, 0); p.inputs['Scale'].default_value = (1 / .30,) * 3
    t.links.new(c.outputs['Object'], p.inputs[0]); t.links.new(p.outputs[0], i.inputs[0]); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(i.outputs[0], s.inputs[0])
    u = t.nodes.new('ShaderNodeBump'); u.inputs['Distance'].default_value = .0015; t.links.new(s.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
    cr = t.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (.30, .17, .07, 1); cr.color_ramp.elements[0].position = .3; cr.color_ramp.elements[1].color = (.74, .53, .29, 1); cr.color_ramp.elements[1].position = .95
    t.links.new(s.outputs[0], cr.inputs[0]); t.links.new(cr.outputs[0], b.inputs['Base Color']); t.links.new(s.outputs[1], b.inputs['Alpha']); return m

def linen():
    m = bpy.data.materials.new('linen'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputMaterial')
    d = t.nodes.new('ShaderNodeBsdfDiffuse'); l = t.nodes.new('ShaderNodeBsdfTranslucent'); x = t.nodes.new('ShaderNodeMixShader'); x.inputs[0].default_value = .5
    c = t.nodes.new('ShaderNodeTexCoord'); wv = []
    for ax in ('X', 'Z'):
        w = t.nodes.new('ShaderNodeTexNoise'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (900, 900, 30) if ax == 'X' else (40, 40, 1400); w.inputs['Scale'].default_value = 1; w.inputs['Detail'].default_value = 2
        t.links.new(c.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], w.inputs['Vector']); wv.append(w)
    a = t.nodes.new('ShaderNodeMath'); a.operation = 'MULTIPLY'; t.links.new(wv[0].outputs[0], a.inputs[0]); t.links.new(wv[1].outputs[0], a.inputs[1])
    r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .12; r.color_ramp.elements[1].position = .42; r.color_ramp.elements[0].color = (.52, .46, .37, 1); r.color_ramp.elements[1].color = (.86, .80, .69, 1)
    t.links.new(a.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], d.inputs[0]); t.links.new(r.outputs[0], l.inputs[0]); t.links.new(d.outputs[0], x.inputs[1]); t.links.new(l.outputs[0], x.inputs[2]); t.links.new(x.outputs[0], o.inputs[0]); return m

# ---------- the room
wall = box('wall', (9, .1, 6), (0, .05, 2), plaster(), 0)
floor = box('floor', (9, 7, .1), (0, -3.4, -.05), mat('floor', (.20, .115, .075), .38, Coat_Weight=.3, Coat_Roughness=.25), 0)
box('skirting', (9, .014, .075), (0, -.007, .0375), mat('skirting', (.62, .58, .50), .5), .003)

# ---------- the cabinet
box('top', (W, D, T), (0, Y, TOP - T / 2), w_top, .0035)
box('bottom', (W, D, T), (0, Y, LEG + T / 2), w_h, .0035)
for s in (-1, 1): box('side', (T, D, H - 2 * T), (s * (W - T) / 2, Y, LEG + H / 2), w_v, .002)
box('back', (W - 2 * T, .006, H - 2 * T), (0, Y + D / 2 - .01, LEG + H / 2), inside, 0)
X1, X2 = -.205, .205                   # the two inner walls: speaker | radio | records
for x in (X1, X2): box('inner', (T * .8, D - .012, H - 2 * T), (x, Y + .004, LEG + H / 2), w_v, .0015)
for sx in (-1, 1):
    for sy in (-1, 1):
        l = lathe('leg', [(0, 0), (.0095, 0), (.0095, .018), (.0100, .018), (.0185, LEG - .004), (0, LEG - .004)], (sx * (W / 2 - .12), Y + sy * (D / 2 - .09), 0), w_v, 48)
        l.rotation_euler = (math.radians(-7 * sy), math.radians(7 * sx), 0); l.location.x += sx * .024; l.location.y += sy * .024
        lathe('tip', [(0, 0), (.0102, 0), (.0104, .022), (0, .022)], l.location, brass, 48).rotation_euler = l.rotation_euler
# speaker
cx, cw = (-W / 2 + T + X1 - T * .4) / 2, X1 - T * .4 + W / 2 - T; ZM, ZH = LEG + H / 2, H - 2 * T
box('speaker board', (cw, .008, ZH), (cx, FRONT + .034, ZM), black, 0)
g = box('cane', (cw, .0005, ZH), (cx, FRONT + .020, ZM), cane(), 0)
for s in (-1, 1): box('bead', (cw, .012, .009), (cx, FRONT + .016, ZM + s * (ZH / 2 - .0045)), w_h, .002); box('bead', (.009, .012, ZH), (cx + s * (cw / 2 - .0045), FRONT + .016, ZM), w_v, .002)
# radio
rx, rw = (X1 + X2) / 2, X2 - X1 - T * .8
box('radio board', (rw, .016, ZH), (rx, FRONT + .020, ZM), w_h, .0015)
DIAL = (rx, FRONT + .0068, LEG + H - T - .088, rw - .060, .098)        # x, y, z, width, height of the glass
plate('dial trim', DIAL[3] + .018, DIAL[4] + .018, .011, .006, (DIAL[0], FRONT + .008, DIAL[2]), brass, rot=(math.radians(90), 0, 0), hole=(DIAL[3], DIAL[4], .006))
glass = mat('dial glass', (.010, .009, .008), .06, Coat_Weight=1, Coat_Roughness=.02); gb = glass.node_tree.nodes['Principled BSDF']; gb.inputs['Emission Color'].default_value = (1, 1, 1, 1); gb.inputs['Emission Strength'].default_value = 0
box('dial', (DIAL[3], .002, DIAL[4]), (DIAL[0], DIAL[1] + .001, DIAL[2]), glass, 0)
KNOB = [(rx - rw / 2 + .058, LEG + .088), (rx + rw / 2 - .058, LEG + .088)]
for x, z in KNOB:
    k = lathe('knob', [(0, 0), (.0305, 0), (.0305, .003), (.0265, .0045), (.0258, .019), (.0240, .0212), (.0205, .0222), (.0200, .0212), (0, .0212)], (x, FRONT + .012, z), bake, 96); k.rotation_euler = (math.radians(90), 0, 0)
    lathe('ring', [(.0305, 0), (.0335, 0), (.0335, .002), (.0305, .0026)], (x, FRONT + .0125, z), brass, 96).rotation_euler = (math.radians(90), 0, 0)
    lathe('cap', [(0, 0), (.0196, 0), (.0190, .0012), (.0150, .0005), (0, .0003)], (x, FRONT + .012 - .0210, z), brass, 96).rotation_euler = (math.radians(90), 0, 0)
f = bpy.data.curves.new('badge', 'FONT'); f.body = 'Radiola'; f.font = bpy.data.fonts.load(f'{A}/fonts/Yellowtail-Regular.ttf'); f.size = .074; f.extrude = .0026; f.bevel_depth = .0005; f.bevel_resolution = 3; f.align_x = f.align_y = 'CENTER'; f.materials.append(brass)
o = link(bpy.data.objects.new('badge', f)); o.location = (rx + .004, FRONT + .0098, LEG + .088); o.rotation_euler = (math.radians(90), 0, 0)
# records: paper white, painted by the app with the colours of the albums
bx0, bx1 = X2 + T * .4 + .004, W / 2 - T - .004; SPINES = []; x = bx0
spines = bpy.data.objects.new('spines', None); link(spines)
while True:
    w = random.uniform(.0040, .0058)
    if x + w > bx1: break
    deep = random.uniform(0, .006); hh = .3135 + random.uniform(-.0012, .0012)
    box('spine', (w - .0005, .30, hh), (x + w / 2, FRONT + .030 + .15 + deep, LEG + T + hh / 2), paper, .0006, spines, 2); SPINES.append((round(x, 5), round(x + w, 5))); x += w
# ---------- the deck
plate('deck', .452, .372, .026, .006, (DISC.x + .030, DISC.y + .006, TOP + .004), cream, bevel=.0018)
lathe('platter', [(0, 0), (.1400, 0), (.1470, .003), (.1475, .016), (.1455, .0185), (.1440, .0185), (0, .0185)], (DISC.x, DISC.y, TOP + .0105), satin, 200)
lathe('mat', [(0, 0), (.1435, 0), (.1435, .0024), (0, .0024)], (DISC.x, DISC.y, TOP + .029), black, 160)
lathe('disc', [(LABEL, 0), (R - .0012, 0), (R, -.0008), (R, -.0016), (R - .001, -.0022), (LABEL, -.0022)], (DISC.x, DISC.y, DISC.z), vinyl(), 256)
lathe('label', [(.0036, .00012), (LABEL, .00012), (LABEL, -.002), (.0036, -.002)], (DISC.x, DISC.y, DISC.z), paper, 200)
lathe('pin', [(.0035, -.004), (.0035, .0065), (.0028, .0085), (0, .0092)], (DISC.x, DISC.y, DISC.z), steel, 48)
lathe('adapter', [(.0195, 0), (.0195, .0025), (.016, .0055), (.005, .008), (.0045, .0075), (.0045, 0)], (DISC.x - .165, DISC.y + .150, TOP + .0075), satin, 96)
# the arm turns around the pivot; 0 points at the spindle
lathe('base', [(0, 0), (.031, 0), (.031, .004), (.0285, .0062), (.0185, .0068), (.0178, .025), (.0165, .0272), (0, .0272)], (PIVOT.x, PIVOT.y, TOP + .0070), steel, 128)
TO = math.atan2(DISC.y - PIVOT.y, DISC.x - PIVOT.x); DD = math.hypot(DISC.x - PIVOT.x, DISC.y - PIVOT.y)
arm = bpy.data.objects.new('arm', None); link(arm); arm.location = (PIVOT.x, PIVOT.y, TOP + .0475)
lathe('hub', [(0, -.0135), (.0135, -.0135), (.0145, -.012), (.0145, .0055), (.0125, .0078), (0, .0084)], (0, 0, 0), steel, 96, arm)
tube('tube', [(-.030, 0, 0), (.03, 0, .0004), (.085, .0125, 0), (.135, .0055, -.002), (.178, -.0035, -.0055)], .0042, steel, arm)
w = lathe('weight', [(0, 0), (.0150, 0), (.0165, .0015), (.0165, .0235), (.0150, .025), (0, .025)], (-.030, 0, 0), satin, 96, arm); w.rotation_euler = (0, math.radians(-90), 0)
h = bpy.data.objects.new('head', None); link(h, arm); h.location = (.178, -.0035, -.0055); h.rotation_euler = (0, math.radians(4), math.radians(-20))
lathe('collar', [(0, 0), (.0056, 0), (.0056, .009), (0, .009)], (0, 0, 0), satin, 48, h).rotation_euler = (0, math.radians(90), 0)
plate('shell', .036, .0165, .004, .0016, (.027, 0, -.0005), black, h, bevel=.0008)
box('cartridge', (.021, .0135, .0078), (.0295, 0, -.0058), mat('cartridge', (.42, .065, .035), .35), .0012, h); box('lift', (.0014, .020, .0012), (.041, -.013, 0), steel, .0004, h)
box('needle', (.007, .0016, .0009), (.0395, 0, -.0112), steel, .0002, h)
rest_at = 118                          # degrees from the spindle where it sleeps
rest = (PIVOT.x + .130 * math.cos(TO + math.radians(rest_at - 72)), PIVOT.y + .130 * math.sin(TO + math.radians(rest_at - 72)))
def angle(r): return math.degrees(math.acos((ARM ** 2 + DD ** 2 - r ** 2) / (2 * ARM * DD)))      # where the needle is at a distance r of the middle
def set_arm(a): arm.rotation_euler = (0, 0, TO + math.radians(a))
IN, END = angle(.1462), angle(.0615); REST = IN + 15
p = (PIVOT.x + .118 * math.cos(TO + math.radians(REST + 3)), PIVOT.y + .118 * math.sin(TO + math.radians(REST + 3)))
lathe('post', [(0, 0), (.0062, 0), (.0062, .003), (.0036, .004), (.0036, .029), (0, .029)], (p[0], p[1], TOP + .007), steel, 48); box('fork', (.004, .016, .006), (p[0], p[1], TOP + .038), steel, .0012).rotation_euler = (0, 0, TO + math.radians(REST + 3))
k = lathe('speed', [(0, 0), (.0125, 0), (.0125, .004), (.010, .010), (0, .0105)], (DISC.x + .196, DISC.y - .135, TOP + .0075), bake, 64)
# ---------- the cover, leaning on the wall. White: the app paints it.
SLX = .245; LEAN = math.radians(9.5)
sleeve = box('sleeve', (SLEEVE, .0034, SLEEVE), (0, 0, 0), paper, .0006); sleeve.rotation_euler = (-LEAN, 0, 0)
sleeve.location = (SLX, -.014 - math.sin(LEAN) * SLEEVE / 2, TOP + math.cos(LEAN) * SLEEVE / 2 + .0004)
# ---------- lamp, plant, coffee
LX, LY = -.465, Y + .10
lathe('lamp base', [(0, 0), (.052, 0), (.054, .004), (.050, .012), (.058, .040), (.060, .062), (.050, .092), (.026, .116), (.014, .128), (.012, .150), (0, .150)], (LX, LY, TOP), white, 128, angle=60)
lathe('neck', [(0, .150), (.0095, .150), (.0095, .178), (0, .178)], (LX, LY, TOP), brass, 48)
shade = lathe('shade', [(.112, .168), (.086, .338)], (LX, LY, TOP), linen(), 160); 
for r_, z_ in ((.1122, .168), (.0862, .338)): lathe('wire', [(r_, z_), (r_ + .0012, z_ + .001), (r_, z_ + .002), (r_ - .0012, z_ + .001), (r_, z_)], (LX, LY, TOP), brass, 128)
bulb = bpy.data.lights.new('bulb', 'POINT'); bulb.shadow_soft_size = .022; bulb_o = link(bpy.data.objects.new('bulb', bulb)); bulb_o.location = (LX, LY, TOP + .245)
before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'{A}/potted_plant_02/potted_plant_02.gltf'); new = [o for o in bpy.data.objects if o not in before]
root = bpy.data.objects.new('plant', None); link(root)
for o in new:
    if not o.parent: o.parent = root
bpy.context.view_layer.update(); zs = [(o.matrix_world @ Vector(c)) for o in new if o.type == 'MESH' for c in o.bound_box]; print('PLANT', [round(max(v[i] for v in zs) - min(v[i] for v in zs), 3) for i in range(3)])
ph = max(v.z for v in zs) - min(v.z for v in zs); root.scale = (.33 / ph,) * 3; root.location = (.505, Y + .060, TOP); root.rotation_euler = (0, 0, math.radians(200))
cup = (.405, Y - .145)
lathe('saucer', [(0, .002), (.022, .002), (.034, .004), (.056, .0105), (.0565, .0118), (.034, .0062), (.022, .0045), (0, .0045)], (*cup, TOP), white, 128, angle=60)
lathe('cup', [(0, .0055), (.017, .0055), (.0185, .008), (.027, .020), (.0325, .038), (.0345, .056), (.0338, .0567), (.0325, .0555), (.0305, .038), (.025, .022), (0, .014)], (*cup, TOP), white, 128, angle=60)
lathe('coffee', [(0, .0475), (.0322, .0475)], (*cup, TOP), mat('coffee', (.018, .007, .003), .05), 96)
e = math.radians(-35); tube('handle', [(.0315, 0, .046), (.047, 0, .046), (.050, 0, .032), (.030, 0, .021)], .0034, white, at=(*cup, TOP)).rotation_euler = (0, 0, e)

# ---------- lights
def sky(on):
    w = bpy.data.worlds.get('sky') or bpy.data.worlds.new('sky'); S.world = w; w.use_nodes = True; t = w.node_tree; t.nodes.clear(); o = t.nodes.new('ShaderNodeOutputWorld'); b = t.nodes.new('ShaderNodeBackground'); t.links.new(b.outputs[0], o.inputs[0])
    b.inputs[1].default_value = 1 if on else 0
    if on:
        i = t.nodes.new('ShaderNodeTexEnvironment'); i.image = bpy.data.images.load(f'{A}/hdri/room.hdr', check_existing=True); c = t.nodes.new('ShaderNodeTexCoord'); m = t.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value = (0, 0, math.radians(float(os.environ.get('SKY', 200))))
        h = t.nodes.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = .25
        t.links.new(c.outputs['Generated'], m.inputs[0]); t.links.new(m.outputs[0], i.inputs[0]); t.links.new(i.outputs[0], h.inputs['Color']); t.links.new(h.outputs[0], b.inputs[0])

def cobogo(n=23, cell=.19, rim=1.2):             # four petals in a square, as in the walls of Recife
    c = bpy.data.curves.new('cobogo', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = .012; c.resolution_u = 12
    def ring(P, hs=None):
        s = c.splines.new('BEZIER'); s.bezier_points.add(len(P) - 1)
        for i, (b, q) in enumerate(zip(s.bezier_points, P)):
            b.co = (*q, 0); b.handle_left_type = b.handle_right_type = 'VECTOR' if not hs else 'FREE'
            if hs: b.handle_left = (*hs[i][0], 0); b.handle_right = (*hs[i][1], 0)
        s.use_cyclic_u = True
    L = n * cell / 2 + rim; ring([(-L, -L), (L, -L), (L, L), (-L, L)])
    for i in range(n):
        for j in range(n):
            ox, oy = (i - (n - 1) / 2) * cell, (j - (n - 1) / 2) * cell
            for q in range(4):
                a = math.radians(45 + 90 * q); u = Vector((math.cos(a), math.sin(a))); v = Vector((-u.y, u.x)); o = Vector((ox, oy)); p0, p1 = o + u * cell * .065, o + u * cell * .60; k = (p1 - p0).length * .36; b = cell * .215
                ring([p0, p1], [(p0 + u * k - v * b, p0 + u * k + v * b), (p1 - u * k + v * b, p1 - u * k - v * b)])
            r = cell * .085
            for dx, dy in ((.5, 0), (0, .5)):
                o = Vector((ox + dx * cell, oy + dy * cell)); k = r * .5523; ring([o + Vector(d) * r for d in ((1, 0), (0, 1), (-1, 0), (0, -1))], [(o + Vector((r, -k)), o + Vector((r, k))), (o + Vector((k, r)), o + Vector((-k, r))), (o + Vector((-r, k)), o + Vector((-r, -k))), (o + Vector((-k, -r)), o + Vector((k, -r)))])
    o = link(bpy.data.objects.new('cobogo', c)); c.materials.append(mat('clay', (.45, .2, .1), .8)); return o
SUNS = {'sun1': (-52, 24, (.0, .0, .90)), 'sun2': (-24, 40, (.05, 0, .85)), 'sun3': (46, 20, (-.03, 0, .88))}   # side, height, where it lands. 1 morning, 2 noon, 3 the end of the day
sun = bpy.data.lights.new('sun', 'SUN'); sun.angle = math.radians(.55); sun.energy = 4; sun_o = link(bpy.data.objects.new('sun', sun)); screen = cobogo()
def aim(k):
    a, e, t = SUNS[k]; a, e = math.radians(a), math.radians(e); d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))      # towards the sun
    sun_o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); screen.location = Vector(t) + d * 1.5
    screen.rotation_euler = (math.radians(90), 0, 0); screen.visible_camera = screen.visible_diffuse = screen.visible_glossy = screen.visible_transmission = False
def light(k):
    sky(k in ('sky', 'all')); sun_o.hide_render = not (k.startswith('sun') or k == 'all'); screen.hide_render = sun_o.hide_render
    if k.startswith('sun'): aim(k)
    if k == 'all': aim(os.environ.get('SUN', 'sun1'))
    bulb_o.hide_render = k not in ('lamp', 'all'); bulb.energy = 5
    gb.inputs['Emission Strength'].default_value = {'dial': 9, 'all': 1.6}.get(k, 0)

# ---------- cameras
def camera(name, width, elev, target, dist, res, shift=(0, 0)):
    c = bpy.data.cameras.new(name); o = link(bpy.data.objects.new(name, c)); e = math.radians(elev); t = Vector(target)
    o.location = t + Vector((0, -math.cos(e), math.sin(e))) * dist; o.rotation_euler = (math.radians(90) - e, 0, 0); c.sensor_width = 36; c.sensor_fit = 'HORIZONTAL'; c.lens = 36 * dist / width; c.shift_x, c.shift_y = shift; o['res'] = res; return o
CAMS = {'wide': camera('wide', 1.70, 23, (.015, Y, .665), 4.6, (2880, 1800)), 'tall': camera('tall', .88, 23, (.04, Y, .80), 4.6, (1320, 2860))}

def grid(cam, o, u, v):                # 3x3 that takes (u, v, 1) on a flat thing to the picture, 0 to 1 from the top left
    import numpy as np
    Q_ = []
    for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
        p = world_to_camera_view(S, cam, o + u * a + v * b); Q_.append((a, b, p.x, 1 - p.y))
    M, B = [], []
    for a, b, x, y in Q_: M += [[a, b, 1, 0, 0, 0, -a * x, -b * x], [0, 0, 0, a, b, 1, -a * y, -b * y]]; B += [x, y]
    h = np.linalg.solve(np.array(M), np.array(B)); return [round(float(x), 7) for x in (*h, 1)]

# ---------- rendering
def setup(cam, scale=1.0, spp=None, alpha=False, border=None):
    S.camera = cam; r = S.render; S.render.engine = 'CYCLES'; c = S.cycles
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    c.device = 'GPU'; c.samples = spp or (96 if Q == 'draft' else 900); c.use_adaptive_sampling = True; c.adaptive_threshold = .03 if Q == 'draft' else .006; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_use_gpu = True
    c.max_bounces = 10; c.diffuse_bounces = 5; c.transparent_max_bounces = 16; c.caustics_reflective = False; c.caustics_refractive = False; c.sample_clamp_indirect = 6
    r.resolution_x, r.resolution_y = cam['res']; r.resolution_percentage = int(100 * scale); r.film_transparent = alpha; r.use_persistent_data = True
    r.use_border = bool(border); r.use_crop_to_border = bool(border)
    if border: r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = border
    S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast' if 'AgX - Medium High Contrast' in [l.name for l in S.view_settings.bl_rna.properties['look'].enum_items] else 'None'
def shoot(path, exr=True):
    i = S.render.image_settings
    if exr: i.file_format = 'OPEN_EXR'; i.color_mode = 'RGBA'; i.color_depth = '16'; i.exr_codec = 'ZIP'
    else: i.file_format = 'JPEG'; i.quality = 92; i.color_mode = 'RGB'
    S.render.filepath = path; bpy.ops.render.render(write_still=True)

LIGHTS = ('sky', 'sun1', 'sun2', 'sun3', 'lamp', 'dial')
armed = [o for o in bpy.data.objects if o == arm or o.parent in (arm, h)]
def show_arm(on, camera=True):
    for o in armed: o.hide_render = not on; o.visible_camera = camera
FRAMES = [REST + (IN - REST) * i / 9 for i in range(9)] + [IN + (END - IN) * i / 31 for i in range(32)]     # asleep to the first groove, then to the last
def px(cam, pts, pad=.0):              # the part of the picture that holds these points
    S.camera = cam; S.render.resolution_x, S.render.resolution_y = cam['res']; bpy.context.view_layer.update()
    q = [world_to_camera_view(S, cam, Vector(p)) for p in pts]
    return [max(0, min(v.x for v in q) - pad), min(1, max(v.x for v in q) + pad), max(0, min(v.y for v in q) - pad), min(1, max(v.y for v in q) + pad)]
def snap(cam, b):                      # on whole pixels, so the piece fits back exactly
    w, h_ = cam['res']; return [math.floor(b[0] * w / 4) * 4 / w, math.ceil(b[1] * w / 4) * 4 / w, math.floor(b[2] * h_ / 4) * 4 / h_, math.ceil(b[3] * h_ / 4) * 4 / h_]
def arm_box(cam): return snap(cam, px(cam, [(PIVOT.x - .215, PIVOT.y - .235, TOP), (PIVOT.x + .075, PIVOT.y + .07, TOP), (PIVOT.x - .215, PIVOT.y + .07, TOP + .09), (PIVOT.x + .075, PIVOT.y - .235, TOP)], .004))
def disc_box(cam): return snap(cam, px(cam, [(DISC.x + R * 1.03 * math.cos(t), DISC.y + R * 1.03 * math.sin(t), z) for t in [i * math.pi / 8 for i in range(16)] for z in (TOP + .028, DISC.z + .010)], .003))
def box_box(cam): return snap(cam, px(cam, [(X2, FRONT, LEG), (W / 2, FRONT, TOP)], .004))

def data():
    d = {'arm': {'frames': len(FRAMES), 'rest': 0, 'first': 9, 'angles': [round(f, 4) for f in FRAMES]}, 'paper': .8, 'lights': LIGHTS}
    for n, cam in CAMS.items():
        S.camera = cam; S.render.resolution_x, S.render.resolution_y = cam['res']; bpy.context.view_layer.update()
        m = sleeve.matrix_world; c = lambda x, z: m @ Vector((x * SLEEVE / 2, -.0017, z * SLEEVE / 2)); g, hh = DIAL[3], DIAL[4]
        top = Vector((DISC.x, DISC.y, DISC.z)); sx, sz = (bx0, LEG + T), (SPINES[-1][1] - bx0, .3135)
        pt = lambda *v: [round(float(a), 6) for a in (lambda q: (q.x, 1 - q.y))(world_to_camera_view(S, cam, Vector(v)))]
        flip = lambda b: [round(b[0], 7), round(1 - b[3], 7), round(b[1] - b[0], 7), round(b[3] - b[2], 7)]
        d[n] = {'size': list(cam['res']),
                'disc': grid(cam, top + Vector((-R, R, 0)), Vector((2 * R, 0, 0)), Vector((0, -2 * R, 0))), 'label': LABEL / R,
                'sleeve': grid(cam, c(-1, 1), c(1, 1) - c(-1, 1), c(-1, -1) - c(-1, 1)),
                'dial': grid(cam, Vector((DIAL[0] - g / 2, DIAL[1], DIAL[2] + hh / 2)), Vector((g, 0, 0)), Vector((0, 0, -hh))),
                'spines': grid(cam, Vector((sx[0], FRONT + .033, sx[1] + sz[1])), Vector((sz[0], 0, 0)), Vector((0, 0, -sz[1]))),
                'wall': grid(cam, Vector((-1, 0, TOP + 1)), Vector((2, 0, 0)), Vector((0, 0, -1))),
                'knobs': [grid(cam, Vector((x - .0265, FRONT - .009, z + .0265)), Vector((.053, 0, 0)), Vector((0, 0, -.053))) for x, z in KNOB],
                'pivot': pt(PIVOT.x, PIVOT.y, TOP + .05), 'cup': pt(cup[0], cup[1], TOP + .06), 'lamp': pt(LX, LY, TOP + .25), 'armBox': flip(arm_box(cam)), 'discBox': flip(disc_box(cam)), 'armPlane': grid(cam, Vector((PIVOT.x - .25, PIVOT.y + .25, TOP + .045)), Vector((.5, 0, 0)), Vector((0, -.5, 0))), 'boxBox': flip(box_box(cam))}
    d['spines'] = [round((a - bx0) / (SPINES[-1][1] - bx0), 5) for a, b in SPINES] + [1]; d['aspectDial'] = round(DIAL[3] / DIAL[4], 4)
    json.dump(d, open(f'{OUT}/scene.json', 'w'), separators=(',', ':'))

# ---------- films: the room with a record on, lit as the app lights it, through a camera that moves
def painted(m, img, size, axes='XZ', gain=1.0, emit=False):      # a picture laid flat on a thing, by its own coordinates
    t = m.node_tree; b = t.nodes['Principled BSDF']; c = t.nodes.new('ShaderNodeTexCoord'); sp = t.nodes.new('ShaderNodeSeparateXYZ'); cb = t.nodes.new('ShaderNodeCombineXYZ'); i = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{A}/art/{img}.png', check_existing=True); i.extension = 'EXTEND'
    t.links.new(c.outputs['Object'], sp.inputs[0])
    for k, ax in enumerate(axes):
        q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY_ADD'; q.inputs[1].default_value = 1 / size[k]; q.inputs[2].default_value = .5; t.links.new(sp.outputs[ax], q.inputs[0]); t.links.new(q.outputs[0], cb.inputs[k])
    t.links.new(cb.outputs[0], i.inputs[0])
    if emit: return i
    g = t.nodes.new('ShaderNodeMix'); g.data_type = 'RGBA'; g.blend_type = 'MULTIPLY'; g.inputs['Factor'].default_value = 1; g.inputs['B'].default_value = (gain,) * 3 + (1,); t.links.new(i.outputs[0], g.inputs['A']); t.links.new(g.outputs['Result'], b.inputs['Base Color']); return i
def dress(mood):
    bpy.data.objects['sleeve'].data.materials[0] = mat('print', rough=.45); painted(bpy.data.objects['sleeve'].data.materials[0], 'cover', (SLEEVE, SLEEVE), gain=.9)
    bpy.data.objects['label'].data.materials[0] = mat('labelled', rough=.5); painted(bpy.data.objects['label'].data.materials[0], 'label', (2 * LABEL, 2 * LABEL), 'XY', .9)
    t = glass.node_tree; i = painted(glass, 'dial', (DIAL[3], DIAL[4]), emit=True); lp = t.nodes.new('ShaderNodeLightPath'); mx = t.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['A'].default_value = (9, 9 * .55, 9 * .22, 1); k = t.nodes.new('ShaderNodeMix'); k.data_type = 'RGBA'; k.blend_type = 'MULTIPLY'; k.inputs['Factor'].default_value = 1; k.inputs['B'].default_value = (1.25, 1.25, 1.25, 1); k.clamp_result = False
    t.links.new(i.outputs[0], k.inputs['A']); t.links.new(k.outputs['Result'], mx.inputs['B']); t.links.new(lp.outputs['Is Camera Ray'], mx.inputs['Factor']); t.links.new(mx.outputs['Result'], gb.inputs['Emission Color']); gb.inputs['Emission Strength'].default_value = 1
    back = mat('backs', rough=.5); t = back.node_tree; c = t.nodes.new('ShaderNodeTexCoord'); e = link(bpy.data.objects.new('ruler', None)); e.location = (bx0, 0, LEG + T); c.object = e; sp = t.nodes.new('ShaderNodeSeparateXYZ'); cb = t.nodes.new('ShaderNodeCombineXYZ'); im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(f'{A}/art/backs.png')
    t.links.new(c.outputs['Object'], sp.inputs[0])
    for k_, (ax, sz) in enumerate((('X', SPINES[-1][1] - bx0), ('Z', .3135))): q = t.nodes.new('ShaderNodeMath'); q.operation = 'DIVIDE'; q.inputs[1].default_value = sz; t.links.new(sp.outputs[ax], q.inputs[0]); t.links.new(q.outputs[0], cb.inputs[k_])
    t.links.new(cb.outputs[0], im.inputs[0]); t.links.new(im.outputs[0], t.nodes['Principled BSDF'].inputs['Base Color'])
    for n, o in enumerate(spines.children): o.hide_render = n >= 12; o.data.materials[0] = back
    sky(True); w = S.world.node_tree; bg = next(n for n in w.nodes if n.type == 'BACKGROUND'); src = bg.inputs[0].links[0].from_socket; mu = w.nodes.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs['Factor'].default_value = 1; mu.inputs['B'].default_value = (*mood['sky'], 1); LIT['sky'] = [mu]; w.links.new(src, mu.inputs['A']); w.links.new(mu.outputs['Result'], bg.inputs[0])
    aim(mood.get('aim', 'sun1')); sun_o.hide_render = screen.hide_render = False; sun.color = mood['sun1']; bulb.color = mood['lamp']; bulb.energy = 5; bulb_o.hide_render = False
    pl = wall.data.materials[0].node_tree; b = pl.nodes['Principled BSDF']; src = b.inputs['Base Color'].links[0].from_socket; mu = pl.nodes.new('ShaderNodeMix'); mu.data_type = 'RGBA'; mu.blend_type = 'MULTIPLY'; mu.inputs['Factor'].default_value = 1; mu.inputs['B'].default_value = (1.02, .97, .89, 1); pl.links.new(src, mu.inputs['A']); pl.links.new(mu.outputs['Result'], b.inputs['Base Color'])
lens_ = bpy.data.cameras.new('film'); film = link(bpy.data.objects.new('film', lens_)); lens_.sensor_width = 36; lens_.sensor_fit = 'HORIZONTAL'
def pose(at, dist, az, el, width, shift=(0, 0), stop=None, focus=None, res=(1600, 1000)):
    a, e_ = math.radians(az), math.radians(el); d = Vector((math.sin(a) * math.cos(e_), -math.cos(a) * math.cos(e_), math.sin(e_))); film.location = Vector(at) + d * dist
    film.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); lens_.lens = 36 * dist / width; lens_.shift_x, lens_.shift_y = shift; lens_.dof.use_dof = bool(stop)
    if stop: lens_.dof.aperture_fstop = stop; lens_.dof.focus_distance = (Vector(focus) - film.location).dot(-d)
    film['res'] = res
LIT = {}
def relight(m):                        # the same lights of the app, in other amounts
    for n in LIT['sky']: n.inputs['B'].default_value = (*m['sky'], 1)
    sun.color = m['sun1']; bulb.color = m['lamp']
def mix_(a, b, t): return [x + (y - x) * t for x, y in zip(a, b)] if isinstance(a, (list, tuple)) else a + (b - a) * t
def soft_(t): return t * t * t * (t * (6 * t - 15) + 10)
# The camera of the page: from the record, close and in the dark, to the whole room. It ends exactly on the camera of the app.
OPEN = {'wide': dict(az=-25, el=58, width=.42, shift=[-.20, 0], res=(1600, 1000)), 'tall': dict(az=-20, el=58, width=.30, shift=[-.02, .34], res=(780, 1690))}
GLINT = []
def glints(q):                         # two lights that only the grooves and the metal see, and one on the record. They leave as the sun comes in.
    if not GLINT:
        for at, kind, w, c in (((-.5, .2, .45), 'AREA', 5, (1, .62, .30)), ((.55, .1, .4), 'AREA', 1.3, (.45, .58, 1)), ((.45, -.25, .8), 'SPOT', 6, (1, .70, .42))):
            l = bpy.data.lights.new('glint', kind); l.color = c; o = link(bpy.data.objects.new('glint', l)); o.location = DISC + Vector(at); o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
            if kind == 'AREA': l.shape = 'RECTANGLE'; l.size, l.size_y = .10, .05; o.visible_diffuse = False
            else: l.spot_size = math.radians(18); l.spot_blend = 1; l.shadow_soft_size = .05
            GLINT.append((l, w))
    for l, w in GLINT: l.energy = w * (1 - q)
def opening(cam, t, mo):
    a = OPEN[cam]; end = dict(at=[.015, Y, .665], width=1.70) if cam == 'wide' else dict(at=[.04, Y, .80], width=.88); k = soft_(t); z = soft_(min(1, t * 1.04))
    lg = lambda x, y, q: math.exp(math.log(x) + (math.log(y) - math.log(x)) * q)
    pose(mix_(list(DISC), end['at'], k), lg(.95, 4.6, k), a['az'] * (1 - z), a['el'] + (23 - a['el']) * k, lg(a['width'], end['width'], k), mix_(a['shift'], [0, 0], k), lg(8, 64, k), mix_(list(DISC), end['at'], k), a['res'])
    d = mo['dark']; e = mo['day']; q = min(1, max(0, (t - .04) / .8)); q = q * q * (3 - 2 * q); relight({x: mix_(d[x], e[x], q) for x in ('sky', 'sun1', 'lamp')}); glints(q)
NEEDLE = None
def needle():                          # where the stylus is now
    bpy.context.view_layer.update(); return arm.matrix_world @ (Vector((.178, -.0035, -.0055)) + Vector((.0395 * math.cos(math.radians(-20)), .0395 * math.sin(math.radians(-20)), -.012)))
MACRO = json.loads(os.environ.get('MACRO', '[[-0.13,-0.31,0.625],0.62,-24,15,0.44,[-0.14,0.02],2.2]'))

os.makedirs(OUT, exist_ok=True); set_arm(IN - (IN - END) * .35)
for job in JOBS:
    k, *a = job.split(':'); spp = int(os.environ.get('SPP', 420)); S.view_settings.exposure = float(os.environ.get('EXP', 0))
    if k == 'look':                    # look:wide:all  a quick photograph
        setup(CAMS[a[0]], float(os.environ.get('SCALE', .5))); light(a[1]); shoot(f'{OUT}/look-{a[0]}-{a[1]}{os.environ.get("TAG", "")}.jpg', False)
    elif k == 'data': data()
    elif k == 'open':                  # open:wide:102[:3,20]  the move of the camera, 60 pictures a second; the last part picks some pictures
        mo = json.load(open(f'{A}/art/open.json')); dress(mo['day']); set_arm(IN - (IN - END) * .22); n = int(a[1]); lb = bpy.data.objects['label']; import time
        opening(a[0], 0, mo); setup(film, float(os.environ.get('SCALE', 1)), spp); S.cycles.adaptive_threshold = .02        # once: preparing costs more than drawing
        for i in ([int(x) for x in a[2].split(',')] if len(a) > 2 else range(n)):
            if os.path.exists(f'{OUT}/open/{a[0]}-{i:03d}.exr') and len(a) < 3: continue
            t0 = time.time(); opening(a[0], i / (n - 1), mo); lb.rotation_euler = (0, 0, -math.radians(10 / 3 * i)); shoot(f'{OUT}/open/{a[0]}-{i:03d}.exr'); print('DONE', i, round(time.time() - t0, 1), flush=True)
    elif k == 'door':                  # door:wide  the picture at rest, large, as it is and with a white label: the page turns the label by itself
        mo = json.load(open(f'{A}/art/open.json')); dress(mo['day']); set_arm(IN - (IN - END) * .22); opening(a[0], 0, mo); setup(film, float(os.environ.get('SCALE', 1.75)), spp); S.cycles.adaptive_threshold = .008; lb = bpy.data.objects['label']
        for i in range(2):
            if i: lb.data.materials[0] = mat('blank', (.8, .8, .8), rough=.5)
            if not os.path.exists(f'{OUT}/open/door_{a[0]}-{i:03d}.exr'): shoot(f'{OUT}/open/door_{a[0]}-{i:03d}.exr')
        bpy.context.view_layer.update(); top = Vector((DISC.x, DISC.y, DISC.z + .00012)); json.dump({'grid': grid(film, top + Vector((-LABEL, LABEL, 0)), Vector((2 * LABEL, 0, 0)), Vector((0, -2 * LABEL, 0)))}, open(f'{OUT}/open/door_{a[0]}.json', 'w')); print('DONE door')
    elif k == 'ledge':                 # a shelf on the wall at dusk, empty: the page stands the records on it
        mo = json.load(open(f'{A}/art/open.json')); dress(mo['day']); relight(mo['shelf']); bulb_o.hide_render = True; sun.angle = math.radians(1.5)
        for o in bpy.data.objects:
            if o.type in ('MESH', 'CURVE') and o.name not in ('wall', 'cobogo'): o.hide_render = True
        screen.hide_render = True; w = cobogo(4, .33, 5); w.rotation_euler = (math.radians(90), 0, 0); w.visible_camera = w.visible_diffuse = w.visible_glossy = w.visible_transmission = False; Z = 1.55      # one window only, so most of the wall rests
        w.location = Vector((.66, 0, Z + .52)) + (sun_o.rotation_euler.to_matrix() @ Vector((0, 0, 1))) * 1.5
        box('ledge', (4.6, .17, .046), (0, -.085, Z - .023), w_h, .004); pose([0, 0, Z + .51], 4.2, 0, 8, 2.7, res=(1600, 1008)); setup(film, float(os.environ.get('SCALE', 1.5)), spp); S.cycles.adaptive_threshold = .01; shoot(f'{OUT}/open/ledge-000.exr')
    elif k == 'needle':                # the picture behind the numbers of the page: the needle at night
        mo = json.load(open(f'{A}/art/open.json')); dress(mo['night']); set_arm(IN - (IN - END) * .3); m = json.loads(os.environ['MACROS'])[0]; pose(*m[:7], needle(), (2000, 1250)); setup(film, float(os.environ.get('SCALE', 1)), spp); S.cycles.adaptive_threshold = .003; S.cycles.adaptive_min_samples = 600; shoot(f'{OUT}/open/needle-000.exr')
    elif k == 'macros':                # tries of the first picture of the film, all in one go
        mo = json.load(open(f'{A}/art/mood.json')); dress(mo); set_arm(IN - (IN - END) * .12)
        if os.environ.get('NOLAMP'):       # its light stays, the lamp itself leaves the picture
            for o in bpy.data.objects:
                if o.name.split('.')[0] in ('lamp base', 'neck', 'shade', 'wire'): o.visible_camera = False
        for n, m in enumerate(json.loads(os.environ['MACROS'])): pose(*m[:7], needle()); setup(film, float(os.environ.get('SCALE', .32))); S.view_settings.exposure = math.log2(mo['exposure']) + m[7]; shoot(f'{OUT}/macro-{n}.jpg', False)
    elif k == 'layer':                 # layer:wide:lamp  the whole picture by one light, without the arm
        show_arm(False); setup(CAMS[a[0]], spp=spp); light(a[1]); shoot(f'{OUT}/{a[0]}-{a[1]}.exr')
    elif k == 'empty':                 # the same, with no records in the cabinet
        show_arm(False); cam = CAMS[a[0]]; setup(cam, spp=spp, border=box_box(cam)); light(a[1])
        for o in spines.children: o.hide_render = True
        shoot(f'{OUT}/{a[0]}-empty-{a[1]}.exr')
        for o in spines.children: o.hide_render = False
    elif k == 'off':                   # off:wide:lamp  the platter with no record on it
        show_arm(False); cam = CAMS[a[0]]; setup(cam, spp=spp, border=disc_box(cam)); light(a[1]); gone = [bpy.data.objects[n] for n in ('disc', 'label')]
        for o in gone: o.hide_render = True
        shoot(f'{OUT}/{a[0]}-off-{a[1]}.exr')
        for o in gone: o.hide_render = False
    elif k == 'arm':                   # arm:wide:lamp  every position, and the shadow of each
        cam = CAMS[a[0]]; lg = a[1]; b = arm_box(cam); rest_ = [o for o in S.objects if o.type in ('MESH', 'CURVE', 'FONT') and o not in armed]
        light(lg); screen.hide_render = True
        for mode in ('body', 'shadow', 'none'):
            setup(cam, spp=max(64, spp // 3), alpha=mode == 'body', border=b); show_arm(mode != 'none', mode == 'body')
            for o in rest_: o.is_holdout = mode == 'body'
            for i, f_ in enumerate(FRAMES if mode != 'none' else FRAMES[:1]): set_arm(f_); shoot(f'{OUT}/arm/{a[0]}-{lg}-{mode}-{i:02d}.exr')
        for o in rest_: o.is_holdout = False
    elif k == 'mask':                  # red: the wall, green: what the app paints, blue: the grooves
        cam = CAMS[a[0]]; show_arm(False); sky(False); sun_o.hide_render = bulb_o.hide_render = screen.hide_render = True
        def flat(c):
            m = bpy.data.materials.new('flat'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e_ = t.nodes.new('ShaderNodeEmission'); e_.inputs[0].default_value = (*c, 1); o_ = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e_.outputs[0], o_.inputs[0]); return m
        M_ = {c: flat(c) for c in ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1))}
        for o in S.objects:
            if o.type not in ('MESH', 'CURVE', 'FONT'): continue
            n = o.name.split('.')[0]; c = (1, 0, 0) if n == 'wall' else (0, 1, 0) if n in ('sleeve', 'label', 'spine', 'dial') else (0, 0, 1) if n == 'disc' else (0, 0, 0)
            if n == 'cane': c = (0, 0, 0)
            o.data.materials.clear(); o.data.materials.append(M_[c])
        setup(cam, spp=64); S.cycles.use_denoising = False; S.cycles.use_adaptive_sampling = False; S.cycles.max_bounces = 0; shoot(f'{OUT}/{a[0]}-mask.exr')
