import { records } from '../src/demo/covers.ts'
import near from './near.json' with { type: 'json' }
import { GET, REPO, SITE, words, type Words } from './words.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const two = ([a, b]: string[], tag = 'h2', id = '') => `<${tag}${id ? ` id="${id}"` : ''}>${esc(a)} <span>${esc(b)}</span></${tag}>`
const mark = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#17100d" stroke="#f6ead6" stroke-opacity=".34" stroke-width="2"/><g fill="#f6ead6"><path id="p" d="M34.100 29.900C39.500 30.700 44.600 26 46.200 17.800 38 19.400 33.300 24.500 34.100 29.900Z" fill="#ffb765"/><path d="M34.100 34.100C33.300 39.500 38 44.600 46.200 46.200 44.600 38 39.500 33.300 34.100 34.100Z"/><path d="M29.900 34.100C24.500 33.300 19.400 38 17.800 46.200 26 44.600 30.700 39.500 29.900 34.100Z"/><path d="M29.900 29.900C30.700 24.500 26 19.400 17.800 17.800 19.400 26 24.500 30.700 29.900 29.900Z"/></g><circle cx="32" cy="32" r="1.800" fill="#ffb765"/></svg>'
const data = (w: Words, version: string) => JSON.stringify({ '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebSite', '@id': SITE + '/#site', name: 'Radiola', url: SITE + '/', inLanguage: ['pt-BR', 'en'] },
  { '@type': 'SoftwareApplication', '@id': SITE + '/#app', name: 'Radiola', url: SITE + w.path, description: w.about, applicationCategory: 'MultimediaApplication', operatingSystem: 'Linux, Windows 10, Windows 11, macOS 14', softwareVersion: version, downloadUrl: SITE + w.path + '#baixar', image: SITE + '/og.jpg', screenshot: SITE + '/og.jpg', license: REPO + '/blob/main/LICENSE', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' }, author: { '@type': 'Person', name: 'Mateus Elias', url: 'https://www.mateuseap.com' }, sameAs: [REPO] },
  { '@type': 'FAQPage', '@id': SITE + w.path + '#faq', inLanguage: w.lang, mainEntity: w.faq.list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
] }).replace(/</g, '\\u003c')

const head = (w: Words, version: string) => `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(w.title)}</title><meta name="description" content="${esc(w.about)}">
<meta name="theme-color" content="#1a110c"><meta name="color-scheme" content="dark"><link rel="canonical" href="${SITE + w.path}">
<link rel="alternate" hreflang="pt-BR" href="${SITE}/"><link rel="alternate" hreflang="en" href="${SITE}/en/"><link rel="alternate" hreflang="x-default" href="${SITE}/en/">
<meta property="og:type" content="website"><meta property="og:site_name" content="Radiola"><meta property="og:locale" content="${w.og}"><meta property="og:url" content="${SITE + w.path}"><meta property="og:title" content="${esc(w.title)}"><meta property="og:description" content="${esc(w.about)}"><meta property="og:image" content="${SITE}/og${w.lang === 'en' ? '-en' : ''}.jpg?v=${version}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(w.alt)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-192.png">
<link rel="stylesheet" href="/site.css"><script type="application/ld+json">${data(w, version)}</script>`

export const lost = () => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Radiola</title><meta name="robots" content="noindex"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/site.css"></head><body class="lost"><main>${mark}<h1>${words.pt.foot.lost}</h1><p lang="en">${words.en.foot.lost}</p><a class="btn" href="/">${words.pt.foot.back}</a></main></body></html>`

// The covers of the three systems, in the same hand of the records of the demo.
const ring = (n: number) => [...Array(n).keys()]
const leaf = (x: number, y: number, r: number, a: number, f: string) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 0C${r * 0.32} ${-r * 0.42} ${r * 0.32} ${-r * 0.78} 0 ${-r}C${-r * 0.32} ${-r * 0.78} ${-r * 0.32} ${-r * 0.42} 0 0Z" fill="${f}"/>`
const sleeve = (bg: string, ink: string, name: string, art: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600"><rect width="600" height="600" fill="${bg}"/>${art}<text x="38" y="552" font-family="Futura, Jost, 'Century Gothic', 'Avenir Next', Helvetica, Arial, sans-serif" font-size="74" font-weight="700" letter-spacing="-2.500" fill="${ink}">${name}</text></svg>`
export const sleeves = {
  linux: sleeve('#f0b43c', '#2a1a11', 'Linux', ring(3).flatMap((i) => ring(2).map((j) => [45, 135, 225, 315].map((a) => leaf(100 + i * 200, 130 + j * 200, 132, a, (i + j) % 2 ? '#b9482c' : '#2a1a11')).join(''))).join('')),
  windows: sleeve('#1f4f86', '#fdf3df', 'Windows', ring(2).flatMap((i) => ring(2).map((j) => `<g transform="translate(${62 + i * 244} ${42 + j * 206})"><rect width="232" height="194" fill="${(i + j) % 2 ? '#8fc4d8' : '#f2c14e'}"/><path d="M0 194A${i ? 232 : 194} 194 0 0 1 232 0V194Z" fill="${(i + j) % 2 ? '#fdf3df' : '#d9593a'}"/></g>`)).join('')),
  macos: sleeve('#f4e7cf', '#2a1a11', 'macOS', ring(6).map((i) => `<path d="M${300 - 250 + i * 40} 440A${250 - i * 40} ${250 - i * 40} 0 0 1 ${550 - i * 40} 440Z" fill="${['#1d5b52', '#3f8f82', '#f2b84b', '#e5803a', '#b9482c', '#f4e7cf'][i]}"/>`).join('')),
}

const icon = { next: '<path d="M6 6.200v11.600l8.800-5.800Z"/><path d="M17.600 6.200v11.600"/>' }
const svg = (d: string, c = '') => `<svg viewBox="0 0 24 24" aria-hidden="true"${c ? ` class="${c}"` : ''}>${d}</svg>`
// The record up close is one photograph; only its label turns, drawn on the photograph by the same nine numbers that the camera had.
// A circle seen at an angle is an ellipse, so a flat transform that lands on that ellipse has the very same edge, and no browser has to agree about perspective (Safari did not).
export function tilt([a, b, c, d, e, f, g, h, i]: number[], w: number, H: number, side: number) {
  const r = 0.5, z = (g + h) * r + i, cx = (w * ((a + b) * r + c)) / z, cy = (H * ((d + e) * r + f)) / z // where the middle of the label is, and the map around it, for a circle of radius 1
  const p = (g * r) / z, q = (h * r) / z, A = (w * a * r) / z - cx * p, B = (w * b * r) / z - cx * q, D = (H * d * r) / z - cy * p, E = (H * e * r) / z - cy * q
  const k = 1 - p * p - q * q, tx = -(A * p + B * q) / k, ty = -(D * p + E * q) / k, sxx = (A * A + B * B) / k + tx * tx, sxy = (A * D + B * E) / k + tx * ty, syy = (D * D + E * E) / k + ty * ty // the ellipse: its middle and its shape
  const det = Math.sqrt(sxx * syy - sxy * sxy), n = Math.sqrt(sxx + syy + 2 * det), R = [(sxx + det) / n, sxy / n, (syy + det) / n] // its square root, then turned to where the label points
  const I = [R[2] / det, -R[1] / det, R[0] / det], t = Math.atan2(I[1] * A + I[2] * D - (I[0] * B + I[1] * E), I[0] * A + I[1] * D + I[1] * B + I[2] * E), C = Math.cos(t), S = Math.sin(t), m = 2 / side
  return { x: cx + tx, y: cy + ty, m: [R[0] * C + R[1] * S, R[1] * C + R[2] * S, R[1] * C - R[0] * S, R[2] * C - R[1] * S].map((v) => v * m) }
}
const SIDE = 400, plane = (k: 'wide' | 'tall') => { const { size: [w, h], box: [x, y, a, b], pin: [X, Y, W, H], grid } = near[k], o = tilt(grid, w, h, SIDE)
  return `<div class="plane ${k}" style="--side:${w}px;width:${w}px;height:${h}px"><img class="lit" src="/film/${k}-label.webp" alt="" width="${a}" height="${b}" style="left:${x}px;top:${y}px"><img class="art" src="/film/label.webp" alt="" width="${SIDE}" height="${SIDE}" style="left:${(o.x - SIDE / 2).toFixed(2)}px;top:${(o.y - SIDE / 2).toFixed(2)}px;transform:matrix(${o.m.map((n) => +n.toFixed(6)).join()},0,0)"><img src="/film/${k}-pin.webp" alt="" width="${W}" height="${H}" style="left:${X}px;top:${Y}px"></div>` }
export const WALLS = ['cal', 'barro', 'mata', 'mar', 'sol', 'noite']

export function page(w: Words, version: string) {
  const age = (i: number) => (i * 17) % 90, plays = [41, 63, 18, 27, 52, 9, 14, 33, 7, 22, 12, 4]
  return `<!doctype html>
<html lang="${w.lang}"><head>${head(w, version)}<!--plain--></head>
<body><a class="skip" href="#main">${w.skip}</a>
<header class="top"><a class="brand" href="${w.path}" aria-label="Radiola">${mark}<b>Radiola</b></a><nav><a class="code" href="${REPO}">${w.code}</a><a href="${w.other.path}" lang="${w.other.lang}" hreflang="${w.other.lang}">${w.other.text}</a><a class="down" href="#baixar">${w.down}</a></nav></header>
<main id="main">
<section class="stage" data-at="near"><div class="live" data-lang="${w.lang === 'en' ? 'en' : 'pt'}"></div>
<div class="near"><picture><source media="(max-aspect-ratio: 95/100)" srcset="/film/tall.webp 780w, /film/tall-2x.webp 1365w" sizes="max(100vw, 47vh)" width="780" height="1690"><img src="/film/wide.webp" srcset="/film/wide.webp 1600w, /film/wide-2x.webp 2800w" sizes="max(100vw, 178vh)" width="1600" height="1000" alt="${esc(w.alt)}" fetchpriority="high"></picture><div aria-hidden="true">${plane('wide')}${plane('tall')}</div></div>
<video class="move" muted playsinline preload="none" aria-hidden="true" tabindex="-1"></video><div class="shade" aria-hidden="true"></div>
<div class="say">${two(w.h1, 'h1')}<p class="lead">${esc(w.lead)}</p><p class="go"><a class="btn" id="get" href="#baixar" data-linux="${esc(w.get('Linux'))}" data-windows="${esc(w.get('Windows'))}" data-macos="${esc(w.get('macOS'))}">${w.down}</a><button class="btn enter" type="button">${w.enter}</button></p><p class="free">${w.free} <a href="#baixar">${w.others}</a></p></div>
<div class="dock" role="group" aria-label="${w.dock.name}"><button class="leave" type="button">${w.leave}</button><div class="turn"><button type="button" data-do="play" class="big" aria-label="${w.dock.pause}" title="${w.dock.pause}" data-play="${w.dock.play}" data-pause="${w.dock.pause}">${svg('<path d="M8 5.400v13.200L18.600 12Z"/>', 'go-on')}${svg('<path d="M7.400 5.500h2.400v13H7.400zM14.200 5.500h2.400v13h-2.400z"/>', 'hold')}</button><button type="button" data-do="next" aria-label="${w.dock.next}" title="${w.dock.next}">${svg(icon.next)}</button></div>
<div class="paints" role="group" aria-label="${w.dock.wall}">${WALLS.map((k, x) => `<button type="button" data-wall="${k}" aria-pressed="${!x}" aria-label="${w.walls[x]}" title="${w.walls[x]}"></button>`).join('')}</div>
<label class="sun"><span class="sr">${w.dock.light}</span>${svg('<circle cx="12" cy="12" r="4.200"/><path d="M12 3.200v1.800M12 19v1.800M3.200 12H5M19 12h1.800M5.800 5.800l1.300 1.300M16.900 16.900l1.300 1.300M18.200 5.800l-1.300 1.300M7.100 16.900l-1.300 1.300"/>')}<input type="range" min="5" max="23.900" step="0.050" value="17.500" aria-valuetext="17:30"></label>
<button class="sound" type="button" aria-pressed="false" aria-label="${w.dock.sound}" title="${w.dock.sound}" data-on="${w.dock.sound}" data-off="${w.dock.quiet}">${svg('<path d="M4 9.600v4.800h3.100l4.400 3.600V6L7.100 9.600Z"/><path class="waves" d="M15.400 9.200a4 4 0 0 1 0 5.600M18 6.600a7.600 7.600 0 0 1 0 10.800"/><path class="nope" d="M16 10l4.400 4.400M20.400 10 16 14.400"/>')}</button></div></section>

<section class="show" aria-labelledby="h-show"><h2 id="h-show" class="sr">${w.show.h}</h2>
<div class="screen">${w.show.list.map(([k, , , a], i) => `<video muted playsinline preload="none" poster="/shots/${k}.webp" width="1600" height="1000" aria-label="${esc(a)}" data-src="/shots/${k}.mp4"${i ? ' hidden' : ''}></video>`).join('')}<button class="still-it" type="button" aria-label="${w.show.stop}" title="${w.show.stop}" data-stop="${w.show.stop}" data-go="${w.show.go}">${svg('<path d="M8 5.400v13.200L18.600 12Z"/>', 'go-on')}${svg('<path d="M7.400 5.500h2.400v13H7.400zM14.200 5.500h2.400v13h-2.400z"/>', 'hold')}</button></div>
<ul class="acts wrap">${w.show.list.map(([k, h, t], i) => `<li${i ? '' : ' class="on"'}><button type="button" aria-pressed="${!i}" data-act="${k}"><b>${esc(h)}</b><span>${esc(t)}</span><i aria-hidden="true"></i></button></li>`).join('')}</ul></section>

<section class="collection" aria-labelledby="h-shelf"><div class="wrap"><h2 id="h-shelf">${w.shelf.h}</h2><p class="lead">${esc(w.shelf.p)}</p>
<div class="kinds" role="group" aria-label="${w.shelf.name}">${w.shelf.tabs.map((t, i) => `<button type="button" data-by="${['recent', 'most', 'lost'][i]}" aria-pressed="${!i}">${t}</button>`).join('')}<p class="aside">${w.shelf.note}</p></div>
<ul class="records" tabindex="0" aria-label="${w.shelf.name}">${records.map((r, i) => ({ r, i })).sort((a, b) => age(a.i) - age(b.i)).map(({ r, i }) => `<li data-age="${age(i)}" data-plays="${plays[i]}" style="--wear:${Math.min(0.9, plays[i] / 70).toFixed(2)}"><span class="face"><span class="lp"><img src="/covers/${i}.svg" alt="" width="80" height="80" loading="lazy"></span><img class="cover" src="/covers/${i}.svg" alt="" width="300" height="300" loading="lazy"></span><b>${r.album}</b><span>${r.artist}</span></li>`).join('')}</ul></div></section>

<section class="files" id="baixar" aria-labelledby="h-files"><div class="wrap"><h2 id="h-files">${w.files.h}</h2><p class="lead">${esc(w.files.p)}</p>
<div class="shop">${w.files.rows.map(([s, need, f, n]) => `<article data-os="${s.toLowerCase()}"><a class="sleeve" href="${GET + f[0][1]}" tabindex="-1" aria-hidden="true"><i></i><img src="/covers/${s.toLowerCase()}.svg" alt="" width="600" height="600" loading="lazy"></a><h3>${s}</h3><p>${esc(need)}</p><a class="btn" href="${GET + f[0][1]}">${f[0][0]} <small>${f[0][2]}</small></a><p class="also">${f.slice(1).map(([t, u]) => `<a href="${GET + u}">${t}</a>`).join('')}</p><details><summary>${w.files.first}</summary><p>${esc(n)}</p></details></article>`).join('')}</div>
<p class="aside">${w.files.why} <a href="${GET}SHA256SUMS.txt">${w.files.sums}</a></p></div></section>

<section class="faq" id="faq" aria-labelledby="h-faq"><div class="wrap"><h2 id="h-faq">${w.faq.h}</h2><div>${w.faq.list.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>
</main>
<footer><div class="wrap"><a class="brand" href="#main">${mark}<b>Radiola</b></a><p>${w.foot.made.replace('Mateus Elias', `<a href="${w.foot.home}">Mateus Elias</a>`)} <a href="${REPO}">GitHub</a></p><p>${w.foot.lines}</p><p>${w.foot.thanks}</p></div></footer>
<script type="module" src="/site.ts"></script></body></html>`
}

export const robots = `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`
export const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${['/', '/en/'].map((p) => `  <url><loc>${SITE + p}</loc><xhtml:link rel="alternate" hreflang="pt-BR" href="${SITE}/"/><xhtml:link rel="alternate" hreflang="en" href="${SITE}/en/"/></url>`).join('\n')}\n</urlset>\n`
export const llms = (version: string) => { const w = words.en; return `# Radiola\n\n> ${w.about}\n\nRadiola is a desktop app, version ${version}, MIT licensed. It does not play music by itself: it shows and controls what another player is playing. "Radiola" is the Brazilian name for the wooden cabinet that joined a radio and a record player.\n\n## What it does\n\n${w.show.list.map(([, a, b]) => `- ${a} ${b}`).join('\n')}\n- ${w.shelf.h} ${w.shelf.p}\n\n## Download\n\n${w.files.rows.map(([s, need, f, n]) => `- ${s} (${need}): ${f.map(([t, u]) => `[${t}](${GET + u})`).join(', ')}. ${n}`).join('\n')}\n\n## Questions\n\n${w.faq.list.map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}\n\n## Links\n\n- [Page in Portuguese](${SITE}/)\n- [Page in English](${SITE}/en/)\n- [Source code](${REPO})\n` }
