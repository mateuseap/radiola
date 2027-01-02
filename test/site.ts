// The built page, as a crawler receives it: run after npm run site.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'
import near from '../site/near.json' with { type: 'json' }
import { tilt } from '../site/page.ts'

const at = (p: string) => new URL('../dist-site/' + p, import.meta.url), text = (p: string) => readFileSync(at(p), 'utf8'), pages = { 'index.html': 'https://radiola.lab.mateuseap.com/', 'en/index.html': 'https://radiola.lab.mateuseap.com/en/' }

for (const [file, url] of Object.entries(pages)) test(`${file} reads whole without JavaScript`, () => {
  const h = text(file), one = (r: RegExp) => { const m = [...h.matchAll(r)]; assert.equal(m.length, 1, String(r)); return m[0][1] }
  assert.ok(one(/<title>(.*?)<\/title>/g).length <= 65); const d = one(/<meta name="description" content="(.*?)"/g); assert.ok(d.length > 90 && d.length <= 170, `${d.length}`)
  assert.equal(one(/<link rel="canonical" href="(.*?)"/g), url); assert.equal([...h.matchAll(/hreflang="(pt-BR|en|x-default)" href="https/g)].length, 3); assert.equal([...h.matchAll(/<h1/g)].length, 1)
  const data = JSON.parse(one(/<script type="application\/ld\+json">(.*?)<\/script>/gs)); assert.deepEqual(data['@graph'].map((x: { '@type': string }) => x['@type']), ['WebSite', 'SoftwareApplication', 'FAQPage'])
  for (const q of data['@graph'][2].mainEntity) assert.ok(h.includes(q.acceptedAnswer.text.replace(/&/g, '&amp;').replace(/"/g, '&quot;')), q.name) // what is said to the crawler is on the page
  const words = h.replace(/<(script|style|svg)\b.*?<\/\1>/gs, '').replace(/<[^>]+>/g, ' ').split(/\s+/).length; assert.ok(words > 420, `${words} words`)
  assert.ok(!h.includes('\u2014')); for (const [, a] of h.matchAll(/<img(?![^>]*\balt=)([^>]*)>/g)) assert.fail('no alt: ' + a)
})
test('every file the page asks for exists', () => {
  for (const f of Object.keys(pages)) for (const [, p] of text(f).matchAll(/(?:src|href|poster|data-src)="(\/[^"#?]*)"/g)) assert.ok(existsSync(at(p.slice(1) + (p.endsWith('/') ? 'index.html' : ''))), p)
  for (const f of ['robots.txt', 'sitemap.xml', 'llms.txt', 'og.jpg', 'og-en.jpg', 'favicon.ico', '404.html', 'scene/scene.json']) assert.ok(existsSync(at(f)), f)
  assert.ok(text('404.html').includes('noindex'))
})
test('the first picture and the opening are small', () => {
  const size = (f: string) => statSync(at(f)).size; for (const s of ['wide', 'tall']) { assert.ok(size(`film/${s}.webp`) < 90_000, s); assert.ok(size(`film/${s}-2x.webp`) < 140_000, s); assert.ok(size(`film/${s}-label.webp`) < 30_000, s); assert.ok(size(`film/${s}.mp4`) < 2_200_000, s) }
  assert.ok(size('shots/ledge.webp') < 90_000); for (const k of ['dial', 'words', 'change', 'day']) { assert.ok(size(`shots/${k}.webp`) < 130_000, k); assert.ok(size(`shots/${k}.mp4`) < 1_900_000, k) }
})
test('the turning label has the very edge of the photographed one', () => {
  for (const { size: [w, h], grid: g } of Object.values(near)) for (let i = 0, o = tilt(g, w, h, 400), [a, b, c, d] = o.m; i < 36; i++) {
    const t = (i * Math.PI) / 18, u = 0.5 + Math.cos(t) / 2, v = 0.5 + Math.sin(t) / 2, z = g[6] * u + g[7] * v + g[8], x = (w * (g[0] * u + g[1] * v + g[2])) / z - o.x, y = (h * (g[3] * u + g[4] * v + g[5])) / z - o.y, k = a * d - b * c, X = (d * x - c * y) / k, Y = (a * y - b * x) / k
    assert.ok(Math.abs(Math.hypot(X, Y) - 200) < 0.01); assert.ok(Math.abs(Math.sin(Math.atan2(Y, X) - t)) < 0.04)
  }
})
