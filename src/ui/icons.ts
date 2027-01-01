// Drawn on 24, one line of 1.7, round ends.
const s = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const f = (d: string) => `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
export const icons = {
  play: f('<path d="M8 5.4v13.2L18.6 12Z"/>'), pause: f('<path d="M7.4 5.5h2.4v13H7.4zM14.2 5.5h2.4v13h-2.4z"/>'),
  next: f('<path d="M6 6.2v11.6l8.8-5.8Z"/><path d="M17.6 6.2v11.6" stroke-width="2.1" stroke-linecap="round"/>'), previous: f('<path d="M18 6.2v11.6L9.2 12Z"/><path d="M6.4 6.2v11.6" stroke-width="2.1" stroke-linecap="round"/>'),
  shuffle: s('<path d="M3.5 7h3.2c4.6 0 5.2 10 9.8 10h3.6M3.5 17h3.2c1.7 0 2.9-1.4 3.9-3.1M13.2 9.4C14 8 15 7 16.5 7h3.6M17.6 4.4 20.4 7l-2.8 2.6M17.6 14.4l2.8 2.6-2.8 2.6"/>'),
  repeat: s('<path d="M4.2 11.4V10a3.4 3.4 0 0 1 3.4-3.4h11.6M16.6 3.8l2.8 2.8-2.8 2.8M19.8 12.6V14a3.4 3.4 0 0 1-3.4 3.4H4.8M7.4 20.2l-2.8-2.8 2.8-2.8"/>'),
  volume: s('<path d="M4 9.6v4.8h3.1l4.4 3.6V6L7.1 9.6ZM15.4 9.2a4 4 0 0 1 0 5.6M18 6.6a7.6 7.6 0 0 1 0 10.8"/>'), mute: s('<path d="M4 9.6v4.8h3.1l4.4 3.6V6L7.1 9.6ZM16 10l4.4 4.4M20.4 10 16 14.4"/>'),
  words: s('<path d="M4.5 6.5h15M4.5 11h10M4.5 15.500h12.500M4.5 20h6.500"/>'), shelf: s('<path d="M4.600 4.500v15M8.400 4.500v15M12.200 4.500v15M15.300 5.100l4.100 14.100"/>'),
  room: s('<path d="M8.300 3.800h7.400l2.800 8.200h-13ZM12 12v8M8.400 20.200h7.200"/>'), full: s('<path d="M4.500 9V4.500H9M15 4.500h4.500V9M19.500 15v4.500H15M9 19.500H4.500V15"/>'), leave: s('<path d="M9 4.500V9H4.500M19.500 9H15V4.500M15 19.500V15h4.500M4.500 15H9v4.500"/>'),
  close: s('<path d="m6 6 12 12M18 6 6 18"/>'), search: s('<circle cx="10.800" cy="10.800" r="5.800"/><path d="m15.200 15.200 4.300 4.300"/>'), back: s('<path d="M14.500 5.500 8 12l6.500 6.500"/>'),
}
