# Fase 2 — Interface ✅

A tela de 2021 (cena, ajustes, faixa de quadros, editor), refeita em React em cima do
core. Ao fim, o código de 2021 saiu da árvore.

## Tarefas

- [x] **2.1** Layout em CSS na mão, tema escuro do original (preto, roxo `#9a20c1`).
      Roboto por `@fontsource`, sem chamada ao Google. Vale de 390 px a 1200 px
- [x] **2.2** Envio de arquivos: `accept="image/svg+xml,.svg"`, arrastar e soltar na
      página inteira, `readTexts` (`Promise.all`) para manter a ordem. Erro de um
      arquivo não derruba os outros. Limite de 10 MB por arquivo
- [x] **2.3** Faixa de quadros: miniatura de cada SVG (`<img>` de blob, onde o SVG não
      executa script), número, nome e botão de remover
- [x] **2.4** Reordenar por arrastar ou pelos botões ◀ ▶. Estado do projeto num reducer
      (`src/app/history.ts`) com desfazer e refazer (Ctrl+Z, Ctrl+Shift+Z, botões),
      100 passos, e digitar num campo de ajuste conta como um passo só
- [x] **2.5** Cena: o SVG que o editor mostra, carregado como documento num
      `<iframe sandbox="allow-same-origin">`. Cada troca é um documento novo, então não
      sobra CSS de antes (bug 4)
- [x] **2.6** Ajustes: duração, atraso, direção, repetição (infinita ou N vezes). A
      animação é gerada a cada mudança; o botão Play virou Tocar/Pausar
- [x] **2.7** Editor CodeMirror 6 com o SVG final. Editar atualiza a prévia (com
      atraso de 250 ms); "Restaurar" volta ao gerado. Enquanto estiver editado à mão,
      mudar quadros ou ajustes não sobrescreve a edição, e a tela avisa
- [x] **2.8** Avisos numa lista: clicar num aviso de quadro seleciona o quadro; num de
      elemento, seleciona o `id` no editor. Erros de arquivo podem ser dispensados
- [x] **2.9** "Baixar SVG" (`animacao.svg`, o texto exato do editor) e "Copiar CSS"
- [x] **2.10** Teclado: espaço toca e pausa, ← → escolhem o quadro, Ctrl+Z e
      Ctrl+Shift+Z desfazem e refazem. Nada disso dispara dentro de campos e do editor
- [x] **2.11** `prefers-reduced-motion`: a prévia começa pausada, com aviso
- [x] **2.12** E2e do fluxo inteiro (`e2e/app.spec.ts`, 26 casos por motor): envia
      quadros com o primeiro sendo o mais lento de ler, confere a ordem, toca, pausa,
      baixa, e o SVG baixado anima aberto sozinho e dentro de um `<img>`
- [x] **2.13** Comparação lado a lado com o código de 2021 e remoção do `legacy/`

## Pronto quando

`make e2e` roda o fluxo inteiro nos três motores (78 casos no total, 26 por motor) e
`make test` passa (82 testes). Abro `localhost:5176`, arrasto SVGs, reordeno, toco,
ajusto, edito e baixo, e o SVG baixado anima sem script e sem depender do app.

## Lado a lado com o código de 2021

`move` (cor e `cx`) e `morph` (`d`, cor e espessura), Chromium, animação pausada em 5
pontos, medindo posição, tamanho e cor. O código de 2021 e o novo **deram o mesmo
resultado nos 10 pontos** (por exemplo `move` a 25%: `cx` 42,1 e cor `rgb(50, 205, 0)`
nos dois). Onde o código de 2021 errava (`gap`, `spin`, `fill:none`) a diferença é a
esperada e está na fase 1.

## O que a verificação achou

- **A prévia piscava vazia ao começar a editar.** O e2e pegou nos três motores: o
  `useDebounced` só atualizava o valor guardado quando o atraso era maior que zero,
  então na troca ele mostrava um valor velho (vazio) por 250 ms.
- **A cena saía com fundo branco.** Só apareceu olhando uma captura de tela, não em
  teste: o iframe pinta um fundo opaco quando o `color-scheme` dele (`dark`, da página)
  difere do do SVG dentro. Corrigido com `color-scheme: normal` no iframe.
- **O botão "+" cobria a miniatura do quadro 3 no celular.** Era `position: absolute`;
  agora fica na linha da faixa.
- **`navigator.clipboard` não existe em `http://` fora de localhost**, que é o caso de
  abrir o dev pelo IP da rede. O app cai para `execCommand('copy')`. O e2e roda contra
  `http://frontend:5176`, que também não é contexto seguro, então esse caminho é o testado.
- **Um teste meu não provava o que dizia:** "o aviso de um elemento leva ao editor"
  só testava a seleção do quadro. Reescrito, agora confere o `id="shape"` selecionado.
- **Os avisos de leitura levavam o número do quadro do momento do envio**, que muda ao
  reordenar. Passaram a citar o nome do arquivo (mudança no core, com teste).
- **O `dragTo` do Playwright funciona com o arrastar HTML5 nos três motores**, então a
  reordenação por arrastar tem teste, não só os botões.
- **O bundle de produção tem 836 KB (uns 280 KB comprimido)** e o Vite avisa. É o
  CodeMirror dentro do bundle principal. Carregar o editor sob demanda (`React.lazy`) é
  a saída óbvia; fica na fase 6, junto com o PWA, onde o tamanho passa a importar.
- **Todos os avisos e erros ficam visíveis sem bloquear:** uma `sanitized` e uma
  `stylesheet-removed` aparecem juntas para o mesmo arquivo hostil.

## Cuidados

- **Miniatura por `<img src=blob:>`** e não por `dangerouslySetInnerHTML`: dentro de
  `<img>` o SVG não roda script, uma barreira a mais além do DOMPurify.
- **Iframe com `allow-same-origin` sem `allow-scripts`.** As duas flags juntas seriam
  perigosas (o documento removeria o próprio sandbox); sozinha, `allow-same-origin` só
  deixa o app alcançar o documento. Não mudar isso sem ler o comentário em `Scene.tsx`.
- **Não há rolagem de tempo ainda** (arrastar para um instante): é da fase 3. A cena
  só toca e pausa.
- **Os avisos da animação usam "quadro N" pela posição atual.** Se o usuário reordena,
  o texto muda junto, porque o aviso é recalculado.
