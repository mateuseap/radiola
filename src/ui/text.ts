// One language at a time, never mixed.
const pt = {
  idle: 'Nada tocando', idleHint: 'Ponha uma música em qualquer player. A Radiola acompanha.', idleDemo: 'Aperte o play para ouvir.',
  play: 'Tocar', pause: 'Pausar', next: 'Próxima', previous: 'Anterior', shuffle: 'Aleatório', repeat: 'Repetir', repeatOne: 'Repetir esta', volume: 'Volume', position: 'Posição na música',
  words: 'Letra', shelf: 'Estante', room: 'Sala', full: 'Tela cheia', leave: 'Sair da tela cheia', close: 'Fechar', noWords: 'Sem letra para esta música',
  lampOn: 'Acender o abajur', lampOff: 'Apagar o abajur', drag: 'Arraste o braço para avançar', openShelf: 'Abrir a estante', tune: 'Trocar de player', listenTo: (n: string) => `Ouvir ${n}`,
  discs: (n: number) => (n === 1 ? '1 disco' : `${n} discos`), heard: (t: string) => `${t} de música`, search: 'Procurar disco ou artista', nothing: 'Nenhum disco com esse nome.',
  recent: 'Recentes', month: 'Este mês', most: 'Mais tocados', lost: 'Esquecidos',
  empty: 'A estante começa vazia', emptyHint: 'Cada álbum que você ouvir por aqui vira um disco nela. Trinta segundos de uma música já contam.',
  monthEmpty: 'Nada tocou este mês ainda.', lostEmpty: 'Nenhum disco esquecido. Aqui ficam os que passam dois meses sem tocar.',
  first: 'Na estante desde', last: 'Tocou por último', times: 'Músicas ouvidas', time: 'Tempo ouvindo', again: 'Pôr para tocar', cant: 'Este player não deixa escolher o disco por aqui.', forget: 'Tirar da estante', forgetSure: 'Tirar mesmo? O histórico dele some.',
  light: 'Luz', auto: 'Pela hora', morning: 'Manhã', noon: 'Meio-dia', dusk: 'Fim de tarde', night: 'Noite', wall: 'Parede', lamp: 'Abajur', lampAuto: 'Quando escurece', on: 'Aceso', off: 'Apagado', tint: 'O abajur puxa a cor da capa',
  walls: { cal: 'Cal', barro: 'Barro', mata: 'Mata', mar: 'Mar', sol: 'Sol', noite: 'Noite' },
  player: 'Player', whoever: 'Quem estiver tocando', window: 'Janela', top: 'Sempre por cima', calm: 'Menos movimento', showWords: 'Mostrar a letra na parede', wordsHint: 'A letra vem do LRCLIB, que recebe o nome da música, do artista e do álbum.',
  language: 'Idioma', keys: 'Atalhos', version: (v: string) => `Versão ${v}`, fresh: (v: string) => `Baixar a versão ${v}`, code: 'Código no GitHub', local: 'A estante fica só neste computador.',
  keyList: [['Espaço', 'tocar ou pausar'], ['← →', 'voltar ou avançar 10 s'], ['Shift ← →', 'trocar de música'], ['↑ ↓', 'volume'], ['E', 'estante'], ['L', 'letra'], ['S', 'sala'], ['F', 'tela cheia']] as [string, string][],
  ago: (d: number) => (d < 1 ? 'hoje' : d < 2 ? 'ontem' : d < 60 ? `há ${Math.floor(d)} dias` : d < 730 ? `há ${Math.floor(d / 30)} meses` : `há ${Math.floor(d / 365)} anos`),
  noGl: 'Este computador não abriu o WebGL 2, que desenha a sala. Atualizar o driver de vídeo costuma resolver.',
}
const en: typeof pt = {
  idle: 'Nothing playing', idleHint: 'Play something in any player. Radiola follows along.', idleDemo: 'Press play to listen.',
  play: 'Play', pause: 'Pause', next: 'Next', previous: 'Previous', shuffle: 'Shuffle', repeat: 'Repeat', repeatOne: 'Repeat this one', volume: 'Volume', position: 'Position in the song',
  words: 'Lyrics', shelf: 'Shelf', room: 'Room', full: 'Full screen', leave: 'Leave full screen', close: 'Close', noWords: 'No lyrics for this song',
  lampOn: 'Turn the lamp on', lampOff: 'Turn the lamp off', drag: 'Drag the arm to seek', openShelf: 'Open the shelf', tune: 'Change player', listenTo: (n) => `Listen to ${n}`,
  discs: (n) => (n === 1 ? '1 record' : `${n} records`), heard: (t) => `${t} of music`, search: 'Find a record or an artist', nothing: 'No record with that name.',
  recent: 'Recent', month: 'This month', most: 'Most played', lost: 'Forgotten',
  empty: 'The shelf starts empty', emptyHint: 'Every album you hear becomes a record on it. Thirty seconds of a song are enough.',
  monthEmpty: 'Nothing played this month yet.', lostEmpty: 'No forgotten records. The ones that go two months without playing show up here.',
  first: 'On the shelf since', last: 'Last played', times: 'Songs heard', time: 'Time listening', again: 'Put it on', cant: 'This player does not take requests from here.', forget: 'Take it off the shelf', forgetSure: 'Are you sure? Its history goes too.',
  light: 'Light', auto: 'By the clock', morning: 'Morning', noon: 'Noon', dusk: 'Dusk', night: 'Night', wall: 'Wall', lamp: 'Lamp', lampAuto: 'When it gets dark', on: 'On', off: 'Off', tint: 'The lamp picks up the colour of the cover',
  walls: { cal: 'Lime', barro: 'Clay', mata: 'Forest', mar: 'Sea', sol: 'Sun', noite: 'Night' },
  player: 'Player', whoever: 'Whoever is playing', window: 'Window', top: 'Always on top', calm: 'Less movement', showWords: 'Show the lyrics on the wall', wordsHint: 'Lyrics come from LRCLIB, which receives the name of the song, the artist and the album.',
  language: 'Language', keys: 'Shortcuts', version: (v) => `Version ${v}`, fresh: (v) => `Download version ${v}`, code: 'Code on GitHub', local: 'The shelf stays on this computer only.',
  keyList: [['Space', 'play or pause'], ['← →', 'back or forward 10 s'], ['Shift ← →', 'change song'], ['↑ ↓', 'volume'], ['E', 'shelf'], ['L', 'lyrics'], ['S', 'room'], ['F', 'full screen']],
  ago: (d) => (d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 60 ? `${Math.floor(d)} days ago` : d < 730 ? `${Math.floor(d / 30)} months ago` : `${Math.floor(d / 365)} years ago`),
  noGl: 'This computer did not open WebGL 2, which draws the room. Updating the video driver usually solves it.',
}
export type Lang = 'pt' | 'en'
export const texts = { pt, en }
export const locale = { pt: 'pt-BR', en: 'en' } as const
export const firstLang = (): Lang => (navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en')
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const long = (s: number) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${Math.floor(s / 3600)} h${Math.round((s % 3600) / 60) ? ` ${Math.round((s % 3600) / 60)} min` : ''}`)
