<img src="public/icon.svg" width="96" alt="">

# Radiola

[Página](https://radiola.lab.mateuseap.com) · [Baixar](https://github.com/mateuseap/radiola/releases/latest) · [English](README.md)

Uma radiola para o que toca no seu computador. Deixe aberta no segundo monitor: o disco gira com a capa da música, o braço acompanha, o sol atravessa a parede por um cobogó, e cada álbum que você ouve vai para a estante.

![A Radiola no fim da tarde](site/shots/hero.webp)

## Instalar

| | |
|---|---|
| **Linux** x86-64, de 2022 ou mais novo | [AppImage](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-linux-x86_64.AppImage) · [.deb](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-linux-amd64.deb) · [.rpm](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-linux-x86_64.rpm) |
| **Windows** 10 ou 11 | [Instalador](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-windows-setup.exe) |
| **macOS** 14 ou mais novo, Intel ou Apple Silicon | [.dmg](https://github.com/mateuseap/radiola/releases/latest/download/Radiola-macos.dmg) |

O app não tem certificado pago, então o sistema pergunta na primeira vez. Windows: **Mais informações**, depois **Executar assim mesmo**. macOS: tente abrir e vá em **Ajustes, Privacidade e Segurança, Abrir Mesmo Assim**. AppImage: `chmod +x`.

## O que ela faz

- **Acompanha qualquer player que o sistema conhece.** Spotify, YouTube Music, Firefox, mpv e os outros no Linux (MPRIS) e no Windows (controle de mídia). No macOS, Spotify e Apple Music. Sem login e sem chave de API.
- **Responde à mão.** Clique no disco para pausar, arraste o braço para avançar, clique no abajur, escolha o player no dial.
- **Guarda uma estante.** Com trinta segundos de uma música, o álbum vira um disco, com o dia em que chegou e quanto já tocou. Veja por mês, mais tocados ou esquecidos.
- **Acompanha o relógio.** Manhã, meio-dia, fim de tarde e noite, ou a hora que você preferir. Seis cores de parede.
- **Mostra a letra na parede**, no tempo da música, quando o [LRCLIB](https://lrclib.net) tem.
- Português e inglês. Teclado: espaço, setas, `E` estante, `L` letra, `S` sala, `F` tela cheia.

## O que sai do seu computador

O nome da música, do artista e do álbum vão para o LRCLIB, para buscar a letra: dá para desligar em Sala. Uma vez por dia ela pergunta ao GitHub se há versão nova. A capa vem do endereço que o player informa. A estante é um arquivo SQLite no seu computador e não vai para lugar nenhum.

Como ela é feita, como compilar e os limites conhecidos estão no [README em inglês](README.md).

## Licença

[MIT](LICENSE). Madeira, parede, planta e luz de estúdio do [Poly Haven](https://polyhaven.com) (CC0). Sem vínculo com Spotify, YouTube, Apple ou LRCLIB.
