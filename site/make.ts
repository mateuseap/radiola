// Writes the page in both languages, builds it, and leaves everything in dist-site: it reads whole without JavaScript.
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'vite'
import { records } from '../src/demo/covers.ts'
import { llms, lost, page, robots, sitemap, sleeves } from './page.ts'
import { words } from './words.ts'

const at = (p: string) => new URL(p, import.meta.url).pathname, out = at('../dist-site'), { version } = JSON.parse(readFileSync(at('../package.json'), 'utf8'))
mkdirSync(at('en'), { recursive: true }); writeFileSync(at('index.html'), page(words.pt, version)); writeFileSync(at('en/index.html'), page(words.en, version)); writeFileSync(at('404.html'), lost())
await build({ root: at('.'), publicDir: false, logLevel: 'warn', build: { outDir: out, emptyOutDir: true, target: 'es2022', assetsInlineLimit: 0, rolldownOptions: { input: [at('index.html'), at('en/index.html'), at('404.html')], external: [/^\/(shots|covers|scene|film)\//, '/first.js'] } } })
for (const f of ['index.html', 'en/index.html', '404.html']) rmSync(at(f)); rmSync(at('en'), { recursive: true })
const font = readdirSync(out + '/assets').find((f) => /^jost-latin-wght.*woff2$/.test(f))
for (const f of ['index.html', 'en/index.html']) writeFileSync(`${out}/${f}`, readFileSync(`${out}/${f}`, 'utf8').replace('<!--plain-->', `<noscript><style>${readFileSync(at('plain.css'), 'utf8').replace(/\/\*.*?\*\/\s*/s, '').trim()}</style></noscript>`).replace('<link rel="canonical"', `<link rel="preload" href="/assets/${font}" as="font" type="font/woff2" crossorigin><link rel="canonical"`))
mkdirSync(out + '/covers'); records.forEach((r, i) => writeFileSync(`${out}/covers/${i}.svg`, r.cover)); for (const [k, v] of Object.entries(sleeves)) writeFileSync(`${out}/covers/${k}.svg`, v)
cpSync(at('../public/scene'), out + '/scene', { recursive: true }); cpSync(at('film'), out + '/film', { recursive: true }); cpSync(at('scene'), out + '/scene', { recursive: true }); cpSync(at('shots'), out + '/shots', { recursive: true }); cpSync(at('../public/icon.svg'), out + '/icon.svg'); cpSync(at('files'), out, { recursive: true })
writeFileSync(out + '/robots.txt', robots); writeFileSync(out + '/sitemap.xml', sitemap); writeFileSync(out + '/llms.txt', llms(version))
console.log('dist-site', version)
