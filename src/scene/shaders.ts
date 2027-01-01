const head = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
vec3 dec(vec3 c) { return pow(c, vec3(2.2)); }
vec2 on(mat3 m, vec2 p) { vec3 q = m * vec3(p, 1.); return q.xy / q.z; }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float inside(vec2 q) { vec2 e = min(q, 1. - q), w = fwidth(q); vec2 a = clamp(e / max(w, 1e-5) + .5, 0., 1.); return a.x * a.y; }
`
export const vertex = `#version 300 es
uniform vec4 view; out vec2 v;
void main() { vec2 p = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2.; v = view.xy + vec2(p.x, 1. - p.y) * view.zw; gl_Position = vec4(p * 2. - 1., 0, 1); }`

// One light, added to the others. v is the place in the photograph.
export const light = head + `
uniform sampler2D plate, bare, mask, dial; uniform vec3 tint; uniform float scale, time; uniform vec4 shelf, words, art; uniform mat3 spines, glass; uniform float full; uniform int kind; uniform float power;
float soft(vec4 r, float e) { vec2 a = smoothstep(vec2(0), vec2(e), v - r.xy) * smoothstep(vec2(0), vec2(e), r.xy + r.zw - v); return a.x * a.y; }
void main() {
  vec3 c = dec(texture(plate, v).rgb);
  vec2 b = (v - shelf.xy) / shelf.zw;
  if (full < 1. && b.x > 0. && b.y > 0. && b.x < 1. && b.y < 1.) { vec2 q = on(spines, v); c = mix(c, dec(texture(bare, b).rgb), smoothstep(full - .002, full + .002, q.x) * step(-.05, q.y)); }
  if (kind == 1) { // the sun: softer behind the words and on the cover, and leaves move in front of the window
    vec3 blur = dec(textureLod(plate, v, 6.5).rgb);
    c = mix(c, blur, max(soft(words, .05) * .86, soft(art, .012) * .62));
    float leaf = noise(v * vec2(5., 3.6) + vec2(time * .11, time * .045)) * .65 + noise(v * vec2(13., 9.) - vec2(time * .17, -time * .06)) * .35;
    c *= mix(.66, 1.12, smoothstep(.28, .66, leaf));
  }
  if (kind == 2) { // the radio: its glass shows the dial, the rest gets the glow
    vec2 q = on(glass, v); float g = texture(mask, v).g * inside(q);
    c = mix(c * tint, dec(texture(dial, clamp(q, 0., 1.)).rgb) / scale * 1.25, g) * power; o = vec4(c * scale, 1); return;
  }
  o = vec4(c * scale * tint, 1);
}`

export const last = head + `
uniform sampler2D room, mask, cover, next, back, label, arm, shade;
uniform vec4 view, cell, armGrid; uniform mat3 sleeve, disc, spines, sleeveOut; uniform vec3 wall, k0, k1, k2; uniform vec2 cup, pixel;
uniform float turn, spin, lift, pose, drop, labelSize, wear, time, full, exposure, steam, grain, armBlend; uniform int frames;
vec3 agx(vec3 c) {
  c = mat3(.842479062253094, .0423282422610123, .0423756549057051, .0784335999999992, .878468636469772, .0784336, .0792237451477643, .0791661274605434, .879142973793104) * c;
  c = clamp((log2(max(c, 1e-6)) + 12.47393) / 16.5, 0., 1.); vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
  float l = dot(c, vec3(.2126, .7152, .0722)); c = pow(max(c, 0.), vec3(1.16)); l = pow(max(l, 0.), 1.16); c = l + 1.2 * (c - l);
  return clamp(mat3(1.19687900512017, -.0528968517574562, -.0529716355144438, -.0980208811401368, 1.15190312990417, -.0980434501171241, -.0990297440797205, -.0989611768448433, 1.15107367264116) * c, 0., 1.);
}
vec3 ink(vec3 p) { float l = max(dot(p, vec3(.21, .72, .07)), 1e-3); return min(p * (pow(l, .62) / l) * 1.06, 1.05); } // print keeps its colours when the room is dark
vec3 show(vec3 l) { return agx(l * exposure); }
vec3 roomAt(vec2 p) { return texture(room, vec2((p.x - view.x) / view.z, 1. - (p.y - view.y) / view.w)).rgb; }
vec4 pick(sampler2D t, vec2 c, float i) { vec2 g = vec2(mod(i, armGrid.x), floor(i / armGrid.x)); vec2 h = .5 / armGrid.zw; return texture(t, (g + clamp(c, h, 1. - h)) / armGrid.xy); }
vec3 worn(vec3 c, vec2 q, float w) { // a cover that leaves the shelf many times keeps the ring of its record
  float r = length(q - .5), n = noise(q * 46.) * .6 + noise(q * 130.) * .4, ring = smoothstep(.022, .0, abs(r - .455)) * smoothstep(.42, .75, n + .18);
  vec2 e = min(q, 1. - q); float edge = smoothstep(.02, .0, min(e.x, e.y)) * smoothstep(.35, .8, n + .12), corner = smoothstep(.07, .0, length(max(vec2(.05) - e, 0.)) < .0001 ? 1. : .05 - length(max(vec2(.05) - e, 0.)));
  return mix(c, vec3(.86, .82, .75), clamp(ring * .55 + edge * .5 + corner * 0., 0., .7) * w);
}
void main() {
  vec3 l = roomAt(v), m = texture(mask, v).rgb; l *= mix(vec3(1), wall, m.r);
  // the record
  vec2 d = (on(disc, v) - .5) * 2.; float r = length(d), a = atan(d.y, d.x), s = a - turn; vec2 dw = fwidth(d);
  if (m.b > .01 && r < 1.02) {
    float dust = noise(vec2(r * 60., 0.) + vec2(cos(s), sin(s)) * 9.) - .5, band = sin(s * 2. + r * 5.) * .5 + sin(s + 1.3) * .5;
    l *= 1. + m.b * (dust * .22 + band * .13) * (.35 + .65 * smoothstep(0., .05, spin + .05)); l += m.b * l * smoothstep(.985, 1., sin(s * 3. + r * 26.)) * .12;
  }
  vec3 c = show(l); vec3 paper = c;
  if (r < labelSize * 1.03) { vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d / labelSize; float k = m.g * smoothstep(1.01, .985, length(q)) * smoothstep(.055, .075, length(q)); vec3 t = texture(label, q * .5 + .5).rgb; c = mix(c, t * ink(paper), k); }
  vec2 q = on(sleeve, v); float k = inside(q) * m.g;
  if (k > 0.) { vec3 t = worn(texture(cover, clamp(q, 0., 1.)).rgb, q, wear); c = mix(c, t * ink(paper), k); }
  vec2 b = on(spines, v); k = inside(b) * m.g * smoothstep(full + .002, full - .002, b.x);
  if (k > 0.) c = mix(c, texture(back, b).rgb * min(paper * 1.12 + .01, 1.), k);
  // a new cover comes down in front of the old one
  if (drop > 0.) { vec2 f = q + vec2(0., drop * 1.25); float e = inside(f), near = 1. - smoothstep(0., .5, drop);
    vec2 h = abs(f - .5 - vec2(.02, .03)) - .5; c *= 1. - .42 * (1. - smoothstep(0., .05 + .2 * drop, length(max(h, 0.)))) * (1. - e) * (.35 + .65 * near);
    if (e > 0.) { vec3 under = show(roomAt(on(sleeveOut, clamp(f, .03, .97)))); c = mix(c, texture(next, clamp(f, 0., 1.)).rgb * ink(under), e); } }
  // the arm
  vec2 p = (v - cell.xy) / cell.zw;
  if (p.x > 0. && p.y > 0. && p.x < 1. && p.y < 1.) {
    float i = floor(pose), f = fract(pose), j = min(i + 1., float(frames - 1)); vec2 up = vec2(0., .016 * lift), sh = vec2(.006, .010) * lift;
    vec3 S = mix(pick(shade, p - sh, i), pick(shade, p - sh, j), f).rgb; vec3 w = vec3(dot(k0, vec3(.33)), dot(k1, vec3(.33)) * .6, dot(k2, vec3(.33)) * .9); float sky = mix(1., min(S.g, S.b), .3);
    c *= mix(1., (w.x * sky + w.y * S.g + w.z * S.b) / max(w.x + w.y + w.z, 1e-4), .92);
    float A = mix(pick(shade, p + up, i).r, pick(shade, p + up, j).r, f); vec3 B = dec(mix(pick(arm, p + up, i), pick(arm, p + up, j), f).rgb);
    c = mix(c, show(B.r * k0 + B.g * k1 + B.b * k2), A * armBlend);
  }
  // the coffee is warm
  if (steam > 0.) { vec2 u = (v - cup) / vec2(.018, .11) * vec2(1, -1); if (u.y > 0. && u.y < 1. && abs(u.x) < 2.) { float n = noise(vec2(u.x * .9 + sin(u.y * 5. - time * .9) * .5, u.y * 3.4 - time * .42)), n2 = noise(vec2(u.x * 1.9 - time * .1, u.y * 6. - time * .7)); c += vec3(1., .97, .92) * smoothstep(.42, .95, n * .7 + n2 * .3) * smoothstep(1.3, .1, abs(u.x)) * smoothstep(0., .12, u.y) * smoothstep(1., .25, u.y) * steam; } }
  vec2 z = gl_FragCoord.xy * pixel - .5; c *= 1. - dot(z, z) * .22; c += (hash(gl_FragCoord.xy + fract(time) * 0.) - .5) * grain; o = vec4(c, 1);
}`
