// The built page, as a crawler receives it: run after npm run site.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { test } from 'node:test'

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
  for (const f of Object.keys(pages)) for (const [, p] of text(f).matchAll(/(?:src|href|poster)="(\/[^"#?]*)"/g)) assert.ok(existsSync(at(p.slice(1) + (p.endsWith('/') ? 'index.html' : ''))), p)
  for (const f of ['robots.txt', 'sitemap.xml', 'llms.txt', 'og.jpg', 'og-en.jpg', 'favicon.ico', '404.html', 'scene/scene.json']) assert.ok(existsSync(at(f)), f)
  assert.ok(text('404.html').includes('noindex'))
})
test('the first picture is small, and the film is whole', () => {
  const film = readdirSync(at('film')), size = (f: string) => statSync(at('film/' + f)).size; for (const [s, n] of [['wide', 72], ['tall', 48]] as const) { const own = film.filter((f) => f.startsWith(s)); assert.equal(own.length, n); assert.ok(size(s + '-000.webp') < 110_000); assert.ok(own.reduce((a, f) => a + size(f), 0) < 7_000_000, s) }
})
