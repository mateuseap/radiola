// Before the first paint: who left the room in another colour or hour goes straight to it, without the opening of the usual one.
try { const s = JSON.parse(localStorage.getItem('radiola.page') || '{}'); if ((s.wall && s.wall !== 'cal') || (typeof s.hour === 'number' && s.hour !== 17.5)) document.documentElement.classList.add('mine') } catch { /* private window */ }
