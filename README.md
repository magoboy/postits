# Post-its

Post-its de papel para acompanhar processos, escondidos na borda direita da tela. Feito para o **Zorin OS 18** (Ubuntu 24.04, GNOME, Wayland), com interface em português do Brasil.

Cada processo vira uma abinha na borda do monitor. Passe o mouse e o post-it desliza para fora com o número, o instrumento, a data da última mudança, a linha do tempo das etapas e o trâmite atual.

![Todos os post-its abertos na borda da tela](docs/img/borda-todos.png)

> Todos os dados das imagens são fictícios.

## O que ele faz

**Abas na borda.** Os post-its ficam recolhidos como abas de 20 px, empilhadas na borda direita. Sempre por cima das outras janelas, fora da barra de tarefas, e abre sozinho com o computador.

<p align="center"><img src="docs/img/borda-recolhida.png" alt="Abas recolhidas na borda" height="360"></p>

**Grupos em pastas.** Junte post-its numa pasta de arquivo com fita colorida. Passe o mouse na pasta para ver as fichas; passe numa ficha para o post-it inteiro saltar.

![Pasta aberta com as fichas e um post-it saltando](docs/img/pasta-aberta.png)

**Novo post-it rápido (Ctrl+Alt+N).** De qualquer lugar, uma folha em branco aparece no meio da tela, sem abrir o programa inteiro. Escreva direto no papel, escolha a etapa, a cor, o grupo e cole bandeirinhas. **Enter** cria e a folha voa para a borda; **Esc** cancela.

![Janela de novo post-it rápido](docs/img/novo-rapido.png)

**Marcadores.** Bandeirinhas adesivas (Urgente, Prazo, Aguardando, Importante, Revisar, ou as suas) saem da beirada do post-it e aparecem em miniatura nas fichas, abas e pastas.

**Fixar na tela.** O alfinete solta um post-it da borda e o deixa fixo onde você arrastar, sempre por cima. A posição é lembrada.

<p align="center"><img src="docs/img/fixado.png" alt="Post-it fixado na tela" width="420"></p>

**Editor.** Crie, edite e apague post-its, etapas, grupos e marcadores, com a prévia de como fica na borda.

![Editor de post-its](docs/img/editor.png)

![Gerenciador de marcadores](docs/img/marcadores.png)

**Sincronização com o celular.** Os post-its podem ficar iguais no computador e no app Android, pelo Google Drive. O arquivo fica na pasta escondida do app no seu Drive, e cada post-it é juntado separadamente, então mudanças feitas nos dois aparelhos não se perdem. Como configurar: [GOOGLE-DRIVE.md](GOOGLE-DRIVE.md).

## Instalar

Baixe o `.deb` na página de [Releases](../../releases) e instale:

```bash
sudo apt install ./postits_1.4.0_amd64.deb
```

Depois procure **Post-its** no menu de aplicativos. O guia completo de uso está em [COMO-INSTALAR.md](COMO-INSTALAR.md).

## Dados

Tudo fica num arquivo JSON local, em `~/.config/postits/dados.json`. Nada sai do computador, a não ser que você ligue a sincronização com o Google Drive. As regras da sincronização estão em [SINCRONIZACAO.md](SINCRONIZACAO.md).

## Rodar a partir do código

Precisa de Node.js.

```bash
npm install
npm start
```

Testes da sincronização:

```bash
npm test
```

Para gerar o instalador `.deb` em `dist/`:

```bash
bash build/build-deb.sh
```

### Por que XWayland

O app roda com `--ozone-platform=x11`. No Wayland puro um programa não consegue se posicionar na borda da tela nem ficar por cima das outras janelas. Pelo mesmo motivo, o atalho global é registrado como atalho personalizado do GNOME (`gsettings`), que chama `postits --novo`.

## Feito com

- [Electron](https://www.electronjs.org/)
- Fontes [Caveat](https://fonts.google.com/specimen/Caveat) e [Patrick Hand](https://fonts.google.com/specimen/Patrick+Hand), sob a SIL Open Font License (licenças em `src/fonts/`)
