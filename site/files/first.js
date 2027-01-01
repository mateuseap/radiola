// Before the first paint: did this person leave the room in another light or colour? Then the photograph of the usual one stays hidden, and a dark room starts dark.
try {
  const s = JSON.parse(localStorage.getItem('radiola.page') || '{}'), light = s.light || 'dusk', h = new Date().getHours(), is = document.documentElement.classList
  if ((s.wall || 'cal') !== 'cal' || light !== 'dusk' || (s.lamp || 'auto') !== 'auto' || s.tint === false) is.add('mine')
  if (light === 'night' || (light === 'auto' && (h < 6 || h > 17))) is.add('late')
} catch { /* private window */ }
