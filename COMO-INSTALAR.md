# Post-its — como instalar e usar

## 1. Instalar
Baixe o `.deb` (na página de Releases do GitHub, ou gere com `bash build/build-deb.sh`), abra o Terminal na pasta dele e rode:

```bash
sudo apt install ./postits_1.4.1_amd64.deb
```

(Ou dê dois cliques no arquivo `.deb` e use "Instalar" na Central de Programas.)

## 2. Abrir
- Procure **Post-its** no menu de aplicativos, ou rode `postits` no terminal.
- Na primeira vez, os 5 processos iniciais já aparecem como abas na **borda direita do monitor mais à direita**.
- Passe o mouse numa aba: o post-it desliza para fora. Tire o mouse: ele se esconde de novo.
- No post-it aberto: clique numa bolinha para marcar a etapa atual (a data vira hoje). O lápis (ou um duplo clique) abre o editor.

## Fixar um post-it na tela
- No post-it aberto, clique no **alfinete** (ao lado do lápis). Ele se solta da borda e fica fixo na tela, sempre por cima.
- Arraste pelo papel para onde quiser. A posição é lembrada, inclusive depois de reiniciar o computador.
- Clique no alfinete laranja para devolvê-lo à borda. A aba dele na borda mostra um alfinete; clicar nela faz o post-it fixado "acenar".
- Também dá para fixar ou devolver pelo editor ("Fixar na tela") e devolver todos pelo menu da bandeja.

## Novo post-it rápido (Ctrl+Alt+N)
- Em qualquer lugar, aperte **Ctrl+Alt+N**: aparece uma folha em branco no meio da tela, sem abrir o programa inteiro.
- Escreva o número, o instrumento e o trâmite direto no papel (**Tab** passa para o próximo campo). Clique numa etapa para escolher onde o processo começa.
- Embaixo, escolha a cor e o grupo. A cor e o grupo ficam lembrados para a próxima folha.
- À direita esperam as **bandeirinhas** (marcadores). Clique numa para colá-la, ou use **Alt+1**, **Alt+2**…
- **Enter** cria o post-it: a folha voa para a borda (ou para a pasta do grupo, que dá uma sacudida). **Esc** cancela.
- O atalho fica nos atalhos do próprio sistema: para trocar a tecla, vá em **Configurações › Teclado › Atalhos personalizados** ("Post-its: novo post-it"). Para desligar, desmarque **Atalho global** no menu da bandeja.
- **Novo post-it** no menu da bandeja abre a mesma folha.

## Marcadores (bandeirinhas)
- Vêm prontos: Urgente, Prazo, Aguardando, Importante e Revisar.
- Aparecem como bandeirinhas adesivas saindo da beirada do post-it, nas fichas da pasta e, em miniatura, na aba ou na pasta da borda.
- No editor, o campo **Marcadores** cola ou tira cada um. **Editar marcadores…** muda nome e cor, cria novos ou apaga (clique duas vezes no ✕).

## Sincronizar com o celular (Google Drive)
- Bandeja › **Sincronizar com Google Drive**. A configuração é feita uma vez só; o passo a passo está em [GOOGLE-DRIVE.md](GOOGLE-DRIVE.md).
- Depois de ligada, a sincronização é sozinha. O menu mostra a conta, a hora da última sincronização e **Sincronizar agora**.

## Grupos (pastas)
- No editor, clique em **+ Grupo** (ou Ctrl+G). Dê um nome, escolha a cor da fita e marque os post-its que ficam guardados nele.
- Também dá para escolher o grupo de cada post-it no campo **Grupo** do formulário, ou criar um grupo novo por ali.
- Na borda, cada grupo vira uma **pasta parda** com o nome na vertical e o número de post-its. Os post-its do grupo não têm aba própria: ficam guardados na pasta.
- Passe o mouse na pasta: ela abre como um fichário, com uma ficha de cada post-it (número, instrumento, mini linha do tempo e trâmite). Passe o mouse numa ficha e o post-it inteiro salta ao lado, onde dá para marcar a etapa, editar ou fixar na tela.
- Na lista do editor, a setinha ao lado do grupo esconde ou mostra os post-its dele, e ▲▼ mudam a ordem das pastas na borda.
- Apagar um grupo não apaga os post-its: eles só voltam a ter aba própria.
- Grupo sem nenhum post-it não aparece na borda.

## 3. Menu da bandeja (ícone de post-it na barra superior)
- **Novo post-it**, **Mostrar todos** (abre todos de uma vez; some quando o mouse sai), **Gerenciar post-its…**
- **Abrir grupo** abre a pasta de um grupo na borda; **Novo grupo…** cria um e abre o editor nele.
- **Tela da borda**: escolha o monitor (padrão: o mais à direita).
- **Iniciar com o computador**: já vem ligado. Ele cria `~/.config/autostart/postits.desktop`; desmarcar apaga esse arquivo.
- **Abrir pasta dos dados** e **Sair**.

## 4. Onde ficam os dados
`~/.config/postits/dados.json`, com uma cópia anterior em `dados.json.bak`. Tudo é local; não usa internet.

## 5. Desinstalar
```bash
sudo apt remove postits
```
Os dados em `~/.config/postits` continuam lá. Apague essa pasta se quiser zerar.

## Por que Electron via XWayland
No GNOME com Wayland, um programa comum não escolhe a própria posição e não consegue ficar sempre por cima.
Testei nesta máquina: em Wayland nativo a janela pedida em x=2560 foi parar em (0,0). Pelo XWayland
(`--ozone-platform=x11`) ela fica exatamente na borda, como janela tipo "dock" (por cima, em todos
os espaços de trabalho, fora da barra de tarefas e do Alt+Tab). Uma máscara recorta a janela para
que só as abas recebam o mouse. O resto da tela continua clicável normalmente. O lançador
`/usr/bin/postits` já força esse modo.
