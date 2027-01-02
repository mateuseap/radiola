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
uniform sampler2D plate, bare, mask, dial; uniform vec3 tint; uniform float scale, time; uniform vec4 shelf, words, art, crop; uniform mat3 spines, glass; uniform float full; uniform int kind; uniform float power;
float soft(vec4 r, float e) { vec2 a = smoothstep(vec2(0), vec2(e), v - r.xy) * smoothstep(vec2(0), vec2(e), r.xy + r.zw - v); return a.x * a.y; }
void main() {
  vec3 c = dec(texture(plate, (v - crop.xy) / crop.zw).rgb);
  vec2 b = (v - shelf.xy) / shelf.zw;
  if (full < 1. && b.x > 0. && b.y > 0. && b.x < 1. && b.y < 1.) { vec2 q = on(spines, v); c = mix(c, dec(texture(bare, b).rgb), smoothstep(full - .002, full + .002, q.x) * step(-.05, q.y)); }
  if (kind == 1) { // the sun: softer behind the words and on the cover, and leaves move in front of the window
    vec3 blur = dec(textureLod(plate, (v - crop.xy) / crop.zw, 6.5).rgb);
    c = mix(c, blur, crop.z < 1. ? 0. : max(soft(words, .05) * .9, soft(art, .012) * .62));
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
uniform sampler2D room, mask, cover, next, back, label, arm, shade, under;
uniform vec4 view, cell, armGrid; uniform mat3 sleeve, disc, spines, sleeveOut, discOut, fly, armIn, armOut; uniform vec4 words, plat; uniform vec2 ink2, swing; uniform float away, far; uniform bool front; uniform vec3 wall, k0, k1, k2; uniform vec2 cup, pixel;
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
vec2 swung(vec2 p, float a) { // the same point of the picture with the arm turned a little more: two photographs become every position between them
  vec2 d = on(armIn, p) - .5; d.y = -d.y; float c = cos(a), s = sin(a); d = mat2(c, s, -s, c) * d; return on(armOut, vec2(d.x, -d.y) + .5);
}
vec2 cellOf(vec2 p) { return (p - cell.xy) / cell.zw; }
vec4 pick(sampler2D t, vec2 c, float i) { float row = floor((i + .5) / armGrid.x); vec2 g = vec2(i - row * armGrid.x, row), h = .5 / armGrid.zw; return texture(t, (g + clamp(c, h, 1. - h)) / armGrid.xy); } // the half keeps 7 / 7 from being 0.9999: the arm vanished there
float within(vec2 c) { vec2 e = min(c, 1. - c); return smoothstep(0., .02, min(e.x, e.y)); } // past the edge of its photograph the arm has nothing to say
vec3 worn(vec3 c, vec2 q, float w) { // a cover that leaves the shelf many times keeps the ring of its record
  float r = length(q - .5), n = noise(q * 46.) * .6 + noise(q * 130.) * .4, ring = smoothstep(.022, .0, abs(r - .455)) * smoothstep(.42, .75, n + .18);
  vec2 e = min(q, 1. - q); float edge = smoothstep(.02, .0, min(e.x, e.y)) * smoothstep(.35, .8, n + .12), corner = smoothstep(.07, .0, length(max(vec2(.05) - e, 0.)) < .0001 ? 1. : .05 - length(max(vec2(.05) - e, 0.)));
  return mix(c, vec3(.86, .82, .75), clamp(ring * .55 + edge * .5 + corner * 0., 0., .7) * w);
}
void main() {
  vec2 o2 = (v - plat.xy) / plat.zw; bool gone = away > 0. && o2.x > 0. && o2.y > 0. && o2.x < 1. && o2.y < 1.; // the platter with no record on it
  vec3 l = gone ? texture(under, vec2(o2.x, 1. - o2.y)).rgb : roomAt(v), m = texture(mask, v).rgb; l *= mix(vec3(1), wall, m.r);
  // Behind the words the wall keeps its paint and gives up its extremes, so they can be read at any hour. ink2: how bright it may be, and how dark.
  { vec2 mid = words.xy + words.zw * .5, e = max(abs(v - mid) - words.zw * .5, 0.) / vec2(.27, .30); float k = exp(-3.2 * dot(e, e)) * m.r, // no edge: it ends as a shadow does
      y = max(dot(l, vec3(.2126, .7152, .0722)), 1e-5), t = y;
    if (ink2.x > 0.) { float a = ink2.x * .62; t = y < a ? y : a + (ink2.x - a) * (1. - exp((a - y) / (ink2.x - a))); } else if (ink2.y > 0.) t = sqrt(y * y + ink2.y * ink2.y);
    float q = mix(1., t / y, k); vec3 h = wall * vec3(1.13, .95, 1.03); l = mix(l * q, h / dot(h, vec3(.2126, .7152, .0722)) * y * q, clamp((1. - q) * 1.1, 0., .8)); } // in the shade the light has no colour of its own: only the paint does
  // the record
  vec2 d = (on(disc, v) - .5) * 2.; float r = length(d), a = atan(d.y, d.x), s = a - turn; vec2 dw = fwidth(d);
  if (!gone) l *= mix(1., .6, m.b); // vinyl is black
  if (!gone && m.b > .01 && r < 1.02) {
    float dust = noise(vec2(r * 60., 0.) + vec2(cos(s), sin(s)) * 9.) - .5, band = sin(s * 2. + r * 5.) * .5 + sin(s + 1.3) * .5;
    l *= 1. + m.b * (dust * .22 + band * .13) * (.35 + .65 * smoothstep(0., .05, spin + .05)); l += m.b * l * smoothstep(.985, 1., sin(s * 3. + r * 26.)) * .12;
  }
  vec3 c = show(l); vec3 paper = c;
  if (!gone && r < labelSize * 1.03) { vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d / labelSize; float k = m.g * smoothstep(1.01, .985, length(q)) * smoothstep(.055, .075, length(q)); vec3 t = texture(label, q * .5 + .5).rgb; c = mix(c, t * ink(paper), k); }
  // the record in the hand
  vec4 rec = vec4(0); if (away > 0. && away < 1.) {
    vec2 u = on(fly, v), e = (u - .5) * 2.; float R = length(e), w = fwidth(R);
    vec2 z = (on(fly, v - vec2(.010, .016)) - .5) * 2.; float near = front ? smoothstep(0., .25, away) : 1.; c *= 1. - .34 * near * (1. - smoothstep(.86, 1.16, length(z))) * (1. - smoothstep(1. - w, 1. + w, R));
    if (R < 1.02) { vec3 x = roomAt(on(discOut, u)) * mix(1., .6, step(labelSize, R)); float A = atan(e.y, e.x), up = smoothstep(0., .6, away); x *= 1. + up * (.9 * pow(abs(cos(A - .9 - up)), 18.) + .25) * step(labelSize, R); vec3 y = show(x);
      if (R < labelSize * 1.05) { vec2 g = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * e / labelSize; g /= max(1., length(g)); vec3 lit = show(roomAt(on(discOut, .5 + (u - .5) * min(1., labelSize * .9 / max(R, 1e-4))))); y = mix(y, texture(label, g * .5 + .5).rgb * ink(lit), smoothstep(labelSize * 1.045, labelSize * 1.015, R)); } // a soft edge, past the paper of the photograph
      rec = vec4(y, smoothstep(1. + w, 1. - w, R) * smoothstep(.018, .026, R)); }
    if (!front) c = mix(c, rec.rgb, rec.a);
  }
  vec2 q = on(sleeve, v); float k = inside(q) * m.g;
  if (k > 0.) { vec3 t = worn(texture(cover, clamp(q, 0., 1.)).rgb, q, wear); c = mix(c, t * ink(paper), k); }
  vec2 b = on(spines, v); k = inside(b) * m.g * smoothstep(full + .002, full - .002, b.x);
  if (k > 0.) c = mix(c, texture(back, b).rgb * min(paper * 1.12 + .01, 1.), k);
  // a new cover comes down in front of the old one
  if (drop > 0.) { vec2 f = q + vec2(0., drop * far); float e = inside(f) * mix(1., m.g, inside(q)), near = 1. - smoothstep(0., .5, drop); // the leaf of the plant stays in front
    vec2 h = abs(f - .5 - vec2(.02, .03)) - .5; c *= 1. - .42 * (1. - smoothstep(0., .05 + .2 * drop, length(max(h, 0.)))) * (1. - e) * (.35 + .65 * near) * m.r;
    if (e > 0.) { vec3 under = show(roomAt(on(sleeveOut, vec2(clamp(f.x, .03, .80), clamp(f.y, .03, .97))))); c = mix(c, texture(next, clamp(f, 0., 1.)).rgb * ink(under), e); } }
  if (front) c = mix(c, rec.rgb, rec.a);
  // the arm
  vec2 p = cellOf(v);
  if (p.x > -.02 && p.y > -.02 && p.x < 1.02 && p.y < 1.02) {
    float i = floor(pose), f = fract(pose), j = min(i + 1., float(frames - 1)); vec2 up = vec2(0., .016 * lift) * cell.zw, sh = vec2(.006, .010) * lift * cell.zw;
    vec2 s0 = cellOf(swung(v - sh, swing.x)), s1 = cellOf(swung(v - sh, swing.y)); vec3 S = mix(mix(vec3(1), pick(shade, s0, i).rgb, within(s0)), mix(vec3(1), pick(shade, s1, j).rgb, within(s1)), f); vec3 w = vec3(dot(k0, vec3(.33)), dot(k1, vec3(.33)) * .6, dot(k2, vec3(.33)) * .9); float sky = mix(1., min(S.g, S.b), .3);
    c *= mix(1., (w.x * sky + w.y * S.g + w.z * S.b) / max(w.x + w.y + w.z, 1e-4), .92);
    vec2 P = cellOf(swung(v + up, swing.x)), Q = cellOf(swung(v + up, swing.y)); float A = mix(pick(shade, P, i).r * within(P), pick(shade, Q, j).r * within(Q), f); vec3 B = dec(mix(pick(arm, P, i), pick(arm, Q, j), f).rgb);
    c = mix(c, show(B.r * k0 + B.g * k1 + B.b * k2), A * armBlend);
  }
  if (front) c = mix(c, rec.rgb, rec.a * smoothstep(.02, .10, away)); // once in the hand it is in front of the arm too
  // the coffee is warm
  if (steam > 0.) { vec2 u = (v - cup) / vec2(.018, .11) * vec2(1, -1); if (u.y > 0. && u.y < 1. && abs(u.x) < 2.) { float n = noise(vec2(u.x * .9 + sin(u.y * 5. - time * .9) * .5, u.y * 3.4 - time * .42)), n2 = noise(vec2(u.x * 1.9 - time * .1, u.y * 6. - time * .7)); c += vec3(1., .97, .92) * smoothstep(.42, .95, n * .7 + n2 * .3) * smoothstep(1.3, .1, abs(u.x)) * smoothstep(0., .12, u.y) * smoothstep(1., .25, u.y) * steam; } }
  vec2 z = gl_FragCoord.xy * pixel - .5; c *= 1. - dot(z, z) * .22; c += (hash(gl_FragCoord.xy + fract(time) * 0.) - .5) * grain; o = vec4(c, 1);
}`
