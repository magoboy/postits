# Sincronização pelo Google Drive (computador ⇄ celular)

Especificação comum ao programa do computador e ao app Android. Os dois lados seguem as mesmas regras e chegam ao mesmo resultado, não importa quem sincroniza primeiro.

## Onde fica

- Um único arquivo, `postits-sync.json`, na **pasta do app** do Google Drive (`appDataFolder`).
  - É uma pasta escondida da conta: o usuário não a vê no Drive e só este app a acessa.
- Permissão pedida ao Google: só `https://www.googleapis.com/auth/drive.appdata`.
- Os dois apps usam **o mesmo projeto do Google Cloud**: um cliente OAuth "Computador" e um "Android".
  - A pasta do app é do projeto, então os dois enxergam o mesmo arquivo.

### Chamadas da API do Drive (v3)

| O quê | Chamada |
|---|---|
| achar o arquivo | `GET https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=name%3D'postits-sync.json'&fields=files(id,version)` |
| ver se mudou | `GET https://www.googleapis.com/drive/v3/files/{id}?fields=id,version` |
| baixar | `GET https://www.googleapis.com/drive/v3/files/{id}?alt=media` |
| criar | `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,version` com metadados `{"name":"postits-sync.json","parents":["appDataFolder"]}` |
| regravar | `PATCH https://www.googleapis.com/upload/drive/v3/files/{id}?uploadType=media&fields=id,version` |

Se a busca achar mais de um arquivo (dois aparelhos criaram ao mesmo tempo), use o de menor `id` em ordem alfabética, junte o conteúdo dos outros nele e apague os outros.

## Formato do arquivo

O mesmo do `dados.json`, com quatro acréscimos e duas ausências.

```json
{
  "versao": 1,
  "fluxoPadrao": ["Protocolo", "Análise", "Ajustes", "Assinatura", "Fim"],
  "fluxoMod": 1765800000000,
  "grupos":     [{ "id": "g1", "nome": "Contratos 2026", "cor": "#5aa9e6", "recolhido": false, "mod": 1765800000000 }],
  "marcadores": [{ "id": "m-urgente", "nome": "Urgente", "cor": "#e03131", "mod": 1765800000000 }],
  "postits": [{
    "id": "p1", "titulo": "12.345/2026", "subtitulo": "Contrato 018/2026", "data": "2026-12-15", "cor": "#ffe873",
    "etapas": [{ "id": "e1", "nome": "Protocolo" }], "atual": "e1", "tramite": "Em análise",
    "grupo": "g1", "marcadores": ["m-urgente"], "mod": 1765800000000
  }],
  "apagados": { "p9": 1765800000000 },
  "ordemMod": { "postits": 1765800000000, "grupos": 0, "marcadores": 0 }
}
```

**Acréscimos** (todos os tempos em milissegundos desde 1970, UTC):

- `mod` em cada post-it, grupo e marcador: quando aquele item mudou pela última vez neste aparelho ou em outro.
- `fluxoMod`: quando `fluxoPadrao` mudou.
- `apagados`: `id → quando foi apagado`, para post-its, grupos e marcadores. Os ids têm prefixos diferentes (`p`, `g`, `m`), então dividem o mesmo mapa. Entradas com mais de 90 dias podem ser descartadas.
- `ordemMod`: quando a ordem de cada lista foi mudada por um "mover para cima/baixo".

**Ausências:** `config` e `fixado` são de cada aparelho e **não** vão para o arquivo.
- Cada lado guarda os seus localmente e nunca os sobrescreve com o que vem do Drive.
- Mudar só `fixado` não conta como mudança do post-it: não muda o `mod`.

Os mesmos campos (`mod`, `fluxoMod`, `apagados`, `ordemMod`) também ficam no arquivo local de cada aparelho. Um app que não conhece um campo deve guardá-lo e devolvê-lo sem mexer.

## Quando um item "mudou"

Cada app guarda uma foto (cópia em texto) de cada item como estava no último salvamento, sem `mod` e sem `fixado`. A cada salvamento:

- item com texto diferente da foto → `mod = agora`;
- item novo → `mod = agora`;
- id que estava na foto e sumiu → `apagados[id] = agora`;
- `fluxoPadrao` diferente → `fluxoMod = agora`;
- os ids que já existiam mudaram de **ordem relativa** entre si → `ordemMod[lista] = agora`. Acrescentar ou apagar itens não conta.

Na **primeira** vez que um app abre o arquivo com esta versão, os itens sem `mod` recebem a data de modificação do arquivo local. Assim, o aparelho que foi mexido por último ganha.

## Como juntar (local + Drive)

Faça o mesmo para `postits`, `grupos` e `marcadores`:

1. `apagados` = união dos dois mapas, ficando com o **maior** tempo de cada id.
2. Para cada id que aparece em qualquer lado, fique com a versão de **maior `mod`**.
   - Em empate de `mod`, fique com a de maior **texto canônico** (ver abaixo), sem as chaves `mod` e `fixado`. A maior string vence.
3. Descarte o item se `apagados[id] >= item.mod`. Se o item for mais novo que o apagamento, ele volta, e o id sai de `apagados`.
4. Post-its: o `fixado` vem sempre do aparelho local (ou `null` se o post-it veio de fora).
5. Ordem:
   - Base = a lista do lado com maior `ordemMod` daquela lista; em empate, a do Drive.
   - Tire da base o que foi descartado.
   - Acrescente no fim os itens que faltam, na ordem do outro lado.
6. `ordemMod` de cada lista = o maior dos dois.

Depois:

- `fluxoPadrao` = o do lado com maior `fluxoMod`. Em empate, o do Drive.
- Arrumação final, igual nos dois lados:
  - post-it com `grupo` que não existe mais → `null`;
  - `marcadores` de um post-it só com ids que existem.
  - Essa arrumação **não** muda `mod`.

### Texto canônico

É o que os dois lados comparam nos empates, então precisa sair idêntico nos dois:

- JSON sem espaços;
- chaves dos objetos em ordem, em todos os níveis, por comparação simples de string (unidades UTF-16, como o `sort()` padrão do JavaScript);
- `null` é escrito como `null`; nenhuma chave é omitida, a não ser `mod` e `fixado` do item;
- escapes iguais aos de `JSON.stringify`:
  - só `"`, `\`, `\b`, `\f`, `\n`, `\r` e `\t` têm escape curto;
  - controles e surrogates soltos viram `\u00xx`;
  - `/` e acentos ficam como estão;
- números inteiros sem `.0`.

Em JavaScript: `JSON.stringify` aplicado depois de ordenar as chaves recursivamente.

### Primeira ligação de um aparelho

Na primeira sincronização de um aparelho (ele nunca sincronizou antes), um post-it local cujo `id` não existe no Drive, mas cujo `titulo` (número do processo, sem espaços nas pontas) é igual ao de um post-it do Drive, **adota o id do Drive** antes de juntar. Isso evita duplicar processos que foram importados à mão antes da sincronização existir.

A adoção vale só para post-its:
- Os marcadores padrão têm ids fixos (`m-urgente`…), então não duplicam.
- Grupos criados à mão nos dois aparelhos, com o mesmo nome, ficam como dois grupos.

### Instalação nova

Os post-its e marcadores de exemplo de uma instalação nova nascem com `mod = 1`, e o `fluxoPadrao` com `fluxoMod = 1`. Assim eles nunca passam por cima de dados de outro aparelho.

### Campos desconhecidos

- Na raiz: ficam os do arquivo local; os do Drive não entram no local.
- Dentro de um item: vão junto com a versão escolhida.

## Quando sincronizar

1. Baixe só se a `version` do Drive mudou desde a última vez. Para saber a `version`, pode tanto pedir o arquivo pelo id quanto refazer a busca pelo nome (que também pega arquivos duplicados).
2. Junte com o local.
3. Se o resultado for diferente do local, salve localmente e atualize a tela (e os widgets).
4. Se o resultado for diferente do que está no Drive, regrave o Drive e anote a nova `version`.

Gatilhos:

- **Computador:** ao abrir; uns segundos depois de cada mudança; a cada minuto; e por "Sincronizar agora" na bandeja.
- **Celular:** ao abrir o app; depois de salvar; e de tempos em tempos em segundo plano (WorkManager, 15 min).

Sem internet, nada se perde: a próxima sincronização junta tudo.

A regravação do Drive não é condicional (sem `If-Match`). Se dois aparelhos regravarem quase juntos, o que perdeu ainda tem as mudanças no arquivo local. Na sincronização seguinte ele vê a `version` nova, junta e manda de novo.

Apagar um grupo no próprio aparelho deixa os post-its dele sem grupo. Esses post-its mudam de texto, então ganham `mod = agora` pela regra da foto. A arrumação da junção, ao contrário, nunca mexe em `mod`.

## Casos de teste

| Situação | Resultado esperado |
|---|---|
| Computador muda o trâmite de `p1` (mod 200), celular muda a cor de `p1` antes (mod 100) | fica a versão do computador inteira (mod 200) |
| Computador apaga `p2` (apagados 300), celular editou `p2` antes (mod 250) | `p2` some dos dois |
| Celular edita `p2` (mod 400) depois de o computador apagar (300) | `p2` volta, com a edição do celular |
| Computador cria `p3`, celular cria `p4` ao mesmo tempo | os dois ficam, nos dois aparelhos |
| Celular move `p1` para o fim (ordemMod 500), computador só editou textos | a ordem do celular vale nos dois |
| Post-it fixado na tela do computador | continua fixado no computador; o celular nem vê o campo |
