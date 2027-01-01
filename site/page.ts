import { records } from '../src/demo/covers.ts'
import { GET, REPO, SITE, words, type Words } from './words.ts'

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')
const two = ([a, b]: string[], tag = 'h2', id = '') => `<${tag}${id ? ` id="${id}"` : ''}>${esc(a)} <span>${esc(b)}</span></${tag}>`
const mark = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="30" fill="#17100d"/><g fill="#f6ead6"><path id="p" d="M34.100 29.900C39.500 30.700 44.600 26 46.200 17.800 38 19.400 33.300 24.500 34.100 29.900Z" fill="#ffb765"/><path d="M34.100 34.100C33.300 39.500 38 44.600 46.200 46.200 44.600 38 39.500 33.300 34.100 34.100Z"/><path d="M29.900 34.100C24.500 33.300 19.400 38 17.800 46.200 26 44.600 30.700 39.500 29.900 34.100Z"/><path d="M29.900 29.900C30.700 24.500 26 19.400 17.800 17.800 19.400 26 24.500 30.700 29.900 29.900Z"/></g><circle cx="32" cy="32" r="1.800" fill="#ffb765"/></svg>'
export const HOURS = [[6.4, 'dawn'], [8.5, 'morning'], [12.5, 'noon'], [16.9, 'dusk'], [18.3, 'sunset'], [22, 'night']] as const

const data = (w: Words, version: string) => JSON.stringify({ '@context': 'https://schema.org', '@graph': [
  { '@type': 'WebSite', '@id': SITE + '/#site', name: 'Radiola', url: SITE + '/', inLanguage: ['pt-BR', 'en'] },
  { '@type': 'SoftwareApplication', '@id': SITE + '/#app', name: 'Radiola', url: SITE + w.path, description: w.about, applicationCategory: 'MultimediaApplication', operatingSystem: 'Linux, Windows 10, Windows 11, macOS 14', softwareVersion: version, downloadUrl: SITE + w.path + '#baixar', image: SITE + '/og.jpg', screenshot: SITE + '/shots/lyrics.webp', license: REPO + '/blob/main/LICENSE', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'BRL' }, author: { '@type': 'Person', name: 'Mateus Elias', url: 'https://www.mateuseap.com' }, sameAs: [REPO] },
  { '@type': 'FAQPage', '@id': SITE + w.path + '#faq', inLanguage: w.lang, mainEntity: w.faq.list.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
] }).replace(/</g, '\\u003c')

const head = (w: Words, version: string) => `<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(w.title)}</title><meta name="description" content="${esc(w.about)}">
<meta name="theme-color" content="#1a110c"><meta name="color-scheme" content="light"><link rel="canonical" href="${SITE + w.path}">
<link rel="alternate" hreflang="pt-BR" href="${SITE}/"><link rel="alternate" hreflang="en" href="${SITE}/en/"><link rel="alternate" hreflang="x-default" href="${SITE}/en/">
<meta property="og:type" content="website"><meta property="og:site_name" content="Radiola"><meta property="og:locale" content="${w.og}"><meta property="og:url" content="${SITE + w.path}"><meta property="og:title" content="${esc(w.title)}"><meta property="og:description" content="${esc(w.about)}"><meta property="og:image" content="${SITE}/og${w.lang === 'en' ? '-en' : ''}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(w.alt)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="32x32"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icon-192.png">
<script src="/first.js"></script><link rel="stylesheet" href="/site.css"><script type="application/ld+json">${data(w, version)}</script>`

export const lost = () => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Radiola</title><meta name="robots" content="noindex"><link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="stylesheet" href="/site.css"></head><body class="lost"><main>${mark}<h1>${words.pt.foot.lost}</h1><p lang="en">${words.en.foot.lost}</p><a class="btn" href="/">${words.pt.foot.back}</a></main></body></html>`

export function page(w: Words, version: string) {
  const age = (i: number) => (i * 17) % 90, plays = [41, 63, 18, 27, 52, 9, 14, 33, 7, 22, 12, 4]
  return `<!doctype html>
<html lang="${w.lang}"><head>${head(w, version)}</head>
<body><a class="skip" href="#main">${w.skip}</a>
<header class="top"><a class="brand" href="${w.path}" aria-label="Radiola">${mark}<b>Radiola</b></a><nav><a href="${REPO}">${w.code}</a><a href="${w.other.path}" lang="${w.other.lang}" hreflang="${w.other.lang}">${w.other.text}</a><a class="btn small" href="#baixar">${w.down}</a></nav></header>
<main id="main">
<section class="hero"><picture class="poster"><source media="(max-aspect-ratio: 112/100)" srcset="/shots/hero-tall.webp" width="1170" height="2535"><img src="/shots/hero.webp" srcset="/shots/hero-small.webp 1280w, /shots/hero.webp 2240w" sizes="100vw" width="2240" height="1400" alt="${esc(w.alt)}" fetchpriority="high"></picture><div class="live" data-lang="${w.lang === 'en' ? 'en' : 'pt'}"></div>
<div class="say">${two(w.h1, 'h1')}<p class="lead">${esc(w.lead)}</p><p class="go"><a class="btn" id="get" href="#baixar" data-linux="${esc(w.get('Linux'))}" data-windows="${esc(w.get('Windows'))}" data-macos="${esc(w.get('macOS'))}">${w.down}</a><a class="text" href="#baixar">${w.others}</a></p><p class="free">${w.free}</p><p class="try">${w.try}</p></div>
<button class="sound" type="button" hidden data-on="${w.sound}" data-off="${w.quiet}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.600v4.800h3.100l4.400 3.600V6L7.100 9.600Z"/><path class="waves" d="M15.400 9.200a4 4 0 0 1 0 5.600M18 6.600a7.600 7.600 0 0 1 0 10.800"/></svg><span>${w.sound}</span></button></section>

<section class="players" aria-labelledby="h-players"><div class="wrap"><div class="tell"><p class="tag">${w.dial.tag}</p>${two(w.dial.h, 'h2', 'h-players')}<p>${esc(w.dial.p)}</p></div>
<div class="radio"><canvas width="1536" height="432" aria-hidden="true"></canvas><div class="stations" role="group" aria-label="${w.dial.hint}">${['Spotify', 'YouTube Music', 'Firefox', 'mpv'].map((n, i) => `<button type="button" aria-pressed="${!i}">${n}</button>`).join('')}</div></div>
<dl class="systems">${w.dial.list.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl></div></section>

<section class="collection" aria-labelledby="h-shelf"><div class="wrap"><div class="tell"><p class="tag">${w.shelf.tag}</p>${two(w.shelf.h, 'h2', 'h-shelf')}<p>${esc(w.shelf.p)}</p></div>
<div class="kinds" role="group" aria-label="${w.shelf.tag}">${w.shelf.tabs.map((t, i) => `<button type="button" data-by="${['recent', 'most', 'lost'][i]}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
<ul class="records">${records.map((r, i) => ({ r, i })).sort((a, b) => age(a.i) - age(b.i)).map(({ r, i }) => `<li data-age="${age(i)}" data-plays="${plays[i]}" style="--wear:${Math.min(0.9, plays[i] / 70).toFixed(2)}"><span class="face"><span class="lp"><img src="/covers/${i}.svg" alt="" width="80" height="80" loading="lazy"></span><img class="cover" src="/covers/${i}.svg" alt="" width="300" height="300" loading="lazy"></span><b>${r.album}</b><span>${r.artist}</span></li>`).join('')}</ul><p class="aside">${w.shelf.note}</p></div></section>

<section class="day" aria-labelledby="h-light"><div class="wrap"><div class="tell"><p class="tag">${w.light.tag}</p>${two(w.light.h, 'h2', 'h-light')}<p>${esc(w.light.p)}</p></div>
<figure class="hours">${HOURS.map(([, n], i) => `<img src="/shots/${n}.webp" width="1600" height="1000" alt="" loading="lazy"${n === 'dusk' ? ' class="on"' : ''} data-i="${i}">`).join('')}</figure>
<div class="when"><output for="hour">16:54</output><input id="hour" type="range" min="0" max="23.99" step="0.05" value="16.9" aria-label="${w.light.hour}"></div><p class="aside">${w.light.note}</p></div></section>

<section class="hand" aria-labelledby="h-hand"><div class="wrap"><div class="tell"><p class="tag">${w.hand.tag}</p>${two(w.hand.h, 'h2', 'h-hand')}<p>${esc(w.hand.p)}</p><ul class="shortcuts">${w.hand.keys.map(([k, v]) => `<li><kbd>${k}</kbd>${v}</li>`).join('')}</ul></div>
<video muted loop playsinline preload="none" poster="/shots/change.webp" width="1120" height="840" aria-label="${esc(w.hand.video)}"><source src="/shots/change.mp4" type="video/mp4"></video></div></section>

<section class="sung" aria-labelledby="h-sung"><img src="/shots/lyrics.webp" srcset="/shots/lyrics-small.webp 1000w, /shots/lyrics.webp 2000w" sizes="100vw" width="2000" height="1250" alt="${esc(w.sung.alt)}" loading="lazy"><div class="wrap"><div class="tell"><p class="tag">${w.sung.tag}</p>${two(w.sung.h, 'h2', 'h-sung')}<p>${esc(w.sung.p)}</p></div></div></section>

<section class="own" aria-labelledby="h-own"><div class="wrap"><div class="tell"><p class="tag">${w.own.tag}</p>${two(w.own.h, 'h2', 'h-own')}</div><dl>${w.own.facts.map(([n, t]) => `<div><dt>${n}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl></div></section>

<section class="files" id="baixar" aria-labelledby="h-files"><div class="wrap"><h2 id="h-files">${w.files.h}</h2><p class="lead">${esc(w.files.p)}</p>
${w.files.rows.map(([s, f, n]) => `<div class="row"><h3>${s}</h3><div>${f.map(([t, u], i) => `<a class="btn${i ? ' thin' : ''}" href="${GET + u}">${t}</a>`).join('')}</div><p>${esc(n)}</p></div>`).join('')}
<p class="aside"><a href="${GET}SHA256SUMS.txt">${w.files.sums}</a></p></div></section>

<section class="faq" id="faq" aria-labelledby="h-faq"><div class="wrap"><h2 id="h-faq">${w.faq.h}</h2><div>${w.faq.list.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}</div></div></section>
</main>
<footer><div class="wrap"><a class="brand" href="#main">${mark}<b>Radiola</b></a><p>${w.foot.made.replace('Mateus Elias', `<a href="${w.foot.home}">Mateus Elias</a>`)} <a href="${REPO}">GitHub</a></p><p>${w.foot.lines}</p><p>${w.foot.thanks}</p></div></footer>
<script type="module" src="/site.ts"></script></body></html>`
}

export const robots = `User-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`
export const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${['/', '/en/'].map((p) => `  <url><loc>${SITE + p}</loc><xhtml:link rel="alternate" hreflang="pt-BR" href="${SITE}/"/><xhtml:link rel="alternate" hreflang="en" href="${SITE}/en/"/></url>`).join('\n')}\n</urlset>\n`
export const llms = (version: string) => { const w = words.en; return `# Radiola\n\n> ${w.about}\n\nRadiola is a desktop app, version ${version}, MIT licensed. It does not play music by itself: it shows and controls what another player is playing. "Radiola" is the Brazilian name for the wooden cabinet that joined a radio and a record player.\n\n## What it does\n\n- ${w.dial.p}\n- ${w.shelf.p}\n- ${w.light.p}\n- ${w.hand.p}\n- ${w.sung.p}\n\n## Players by system\n\n${w.dial.list.map(([a, b]) => `- ${a}: ${b}`).join('\n')}\n\n## Download\n\n${w.files.rows.map(([s, f, n]) => `- ${s}: ${f.map(([t, u]) => `[${t}](${GET + u})`).join(', ')}. ${n}`).join('\n')}\n\n## Questions\n\n${w.faq.list.map(([q, a]) => `### ${q}\n\n${a}`).join('\n\n')}\n\n## Links\n\n- [Page in Portuguese](${SITE}/)\n- [Page in English](${SITE}/en/)\n- [Source code](${REPO})\n` }
