# Sincronizar com o Google Drive

O Post-its do computador e o app Android podem manter os mesmos post-its pelo Google Drive.

- O arquivo fica na **pasta escondida do app** no seu Drive. Você não o vê na lista de arquivos, e o app não enxerga o resto do seu Drive.
- Cada post-it é juntado separadamente: se você mexer num processo no celular e em outro no computador, as duas mudanças ficam.

Para isso o Google exige um "projeto" no Google Cloud, que é o que dá aos apps permissão de usar o Drive. É de graça e você faz uma vez só, em uns 10 minutos.

## 1. Criar o projeto

1. Abra <https://console.cloud.google.com/projectcreate> e entre com a sua conta Google.
2. Em **Nome do projeto**, escreva `Post-its` e clique em **Criar**.
3. Confira, no alto da página, se o projeto **Post-its** está selecionado.

## 2. Ligar a API do Google Drive

1. Abra <https://console.cloud.google.com/apis/library/drive.googleapis.com>.
2. Clique em **Ativar**.

## 3. Configurar a tela de permissão

1. Abra <https://console.cloud.google.com/auth/overview> e clique em **Primeiros passos**.
2. Preencha:
   - **Nome do app:** `Post-its`;
   - **E-mail para suporte:** o seu;
   - **Público:** **Externo**;
   - **Dados de contato:** o seu e-mail.
3. Aceite a política e clique em **Criar**.
4. No menu da esquerda, abra **Acesso a dados** e clique em **Adicionar ou remover escopos**.
5. Procure `drive.appdata` (`.../auth/drive.appdata`), marque, clique em **Atualizar** e depois em **Salvar**.
6. No menu da esquerda, abra **Público-alvo** e clique em **Publicar app** › **Confirmar**. O status deve ficar **Em produção**.
   - Se ficar "Em teste", o Google pede para entrar de novo a cada 7 dias.
   - A permissão `drive.appdata` é considerada "não sensível", então o Google não deve pedir verificação.

## 4. Criar a chave do computador

1. No menu da esquerda, abra **Clientes** e clique em **Criar cliente**.
2. **Tipo de aplicativo:** **App para computador**. **Nome:** `Computador`. Clique em **Criar**.
3. Na janela que aparece, clique em **Baixar JSON** e guarde o arquivo.
   - Esse arquivo é uma chave da sua conta: não mande para ninguém e não coloque em repositórios.

## 5. Criar a chave do celular

1. Em **Clientes**, clique em **Criar cliente** de novo.
2. **Tipo de aplicativo:** **Android**. **Nome:** `Android`.
3. Preencha o **nome do pacote** e a **impressão digital SHA-1** do seu APK.
4. Clique em **Criar**. Não precisa baixar nada: o Google reconhece o app pela assinatura.

## 6. Ligar o computador

1. No ícone do Post-its na bandeja, abra **Sincronizar com Google Drive** › **Configurar (escolher arquivo de credenciais)…**.
2. Escolha o arquivo JSON baixado no passo 4. O navegador abre a página de login do Google.
3. Entre com a mesma conta e permita o acesso. Aparece um post-it dizendo **Pronto!**.
   - Se o Google mostrar "o Google não verificou este app", clique em **Avançado** › **Acessar Post-its**. O app é seu.
4. A partir daí o computador sincroniza sozinho:
   - ao abrir;
   - alguns segundos depois de cada mudança;
   - a cada minuto.

   No menu aparecem a conta, a hora da última sincronização e **Sincronizar agora**.

## 7. Ligar o celular

No app Android, abra **Sincronizar com Google Drive**, toque em **Entrar** e escolha a mesma conta.

## Perguntas

**E se eu já tinha os mesmos processos nos dois?** Na primeira sincronização, processos com o mesmo número viram um só. Fica a versão do aparelho que foi mexido por último.

**E sem internet?** Cada aparelho continua funcionando com os seus dados. Na próxima sincronização tudo se junta.

**Post-it fixado na tela?** A posição na tela é só do computador e não vai para o Drive.

**Como desligar?** Bandeja › **Sincronizar com Google Drive** › **Desligar e sair da conta Google**. Os post-its continuam no computador. Para apagar também o arquivo do Drive: <https://drive.google.com> › engrenagem › **Configurações** › **Gerenciar apps** › Post-its › **Excluir dados ocultos do app**.

**Onde ficam as coisas no computador?** Na pasta `~/.config/postits/`:

| Arquivo | O que é |
|---|---|
| `google-credenciais.json` | a chave do passo 4 |
| `google-token.bin` | a autorização, cifrada pelo chaveiro do sistema |
| `sincronizacao.json` | a hora e a versão da última sincronização |

Os detalhes técnicos estão em [SINCRONIZACAO.md](SINCRONIZACAO.md).
