# svgAnimator — roadmap

Você desenha os quadros no Inkscape, sobe os SVGs, e o svgAnimator descobre o que
mudou entre eles e gera a animação: um SVG com `<style>` e `@keyframes`, CSS puro e
sem JavaScript, ou um GIF, sem timeline manual. É o projeto de 2021, reescrito para
hoje: mesmo princípio (animar por diferença entre quadros), com core testado,
timeline, morph de path e Docker.

**Escala assumida:** uma pessoa, no navegador, com dezenas de quadros e centenas de
elementos por SVG. Não tem backend, conta nem banco: o projeto vive no navegador e em
arquivo. Nada aqui é dimensionado para colaboração ou volume, e isso é decisão, não
omissão.

O que o original faz e onde ele erra está na tabela *Herança* abaixo. O código de 2021
saiu da árvore quando a fase 2 igualou o comportamento; continua no histórico, no commit
`edd10ea`.

---

## Fases

Cada fase termina em algo que roda e não depende de fase posterior.

| # | Fase | Termina quando |
|---|---|---|
| 0 ✅ | [Esqueleto](roadmap/phase_00.md) | `make dev` sobe tudo numa máquina só com Docker |
| 1 ✅ | [Core](roadmap/phase_01.md) | quadros entram, CSS sai, um teste por bug do original passa, e sei em que navegador o `d` anima |
| 2 ✅ | [Interface](roadmap/phase_02.md) | faço no navegador tudo o que a versão de 2021 fazia, sem os bugs |
| 3 ✅ | [Timeline e projeto](roadmap/phase_03.md) | ajusto tempo e easing por quadro, fecho a aba e o projeto continua lá |
| 4 ✅ | [Morph e reserva](roadmap/phase_04.md) | o morph funciona entre paths de estruturas diferentes e no WebKit, em SVG + CSS puro |
| 5 | [Exportar](roadmap/phase_05.md) | baixo GIF, WebM, sprite sheet e PNGs da animação |
| 6 | [Produção](roadmap/phase_06.md) | no ar em https, instalável, com README e demo |
| 7 | [IA](roadmap/phase_07.md) | peço "faz o olho piscar" e recebo quadros ou CSS para revisar |
| — | [Depois](roadmap/later.md) | ideias sem data |

---

## Herança

O que a análise do código de 2021 achou, e em que fase cada coisa morre. Cada linha
ganhou um teste; os defeitos foram reproduzidos no código antigo antes de sair dele.

| # | Problema em 2021 | Onde | Some na fase |
|---|---|---|---|
| 1 | Ordem dos quadros depende de qual `FileReader` termina primeiro | `interface.js:22-32` | 2 (`Promise.all` mantém a ordem) |
| 2 | Arrays de `transform` e `transform-origin` só recebem `push` quando o quadro tem transform, e os keyframes saem desalinhados | `svgAnimator.js:118-166` | 1 (valor por quadro, com posição) |
| 3 | Quadros entram no DOM da página com ids repetidos, e `$(id)` pega o primeiro do documento. Latente: hoje dá certo porque a cena vem antes na página | `svgAnimator.js:20-75` | 1 (cada quadro é um documento próprio) |
| 4 | Cada Play cria outro `<style>` no `<head>` e nunca remove o anterior | `svgAnimator.js:77` | 2 (o preview troca o conteúdo de um `<style>` só) |
| 5 | Transform por regex: ordem fixa, sem `scale` nem `skew`, e `rotate(30 10 20)` sai como `rotate(45 50 50deg)`, CSS inválido, e o keyframe perde a rotação | `svgAnimator.js:14` | 1 (parser próprio, conferido contra o do navegador) |
| 6 | SVG enviado entra por `.html()`, então `<script>` e `onload` rodam. `accept="image/svg"` está errado | `interface.js:26`, `index.html` | 1 e 2 (DOMParser + DOMPurify, `image/svg+xml`) |
| 7 | Sem README, licença, teste, `package.json`. 51 MB de Ace dentro do repo | — | 0 |
| 8 | `fill:none` (e todo valor `none`) é descartado dos keyframes: um `fill` que parte de `none` fica com o 0% vazio | `svgAnimator.js:228` | 1 (o valor sai como está) |

---

## Stack

Mesmo molde do `tarot`, `shouldWe` e `Portfolio_tracker_3`, sem a parte de servidor.
Projeto novo começa na versão mais nova de tudo.

```
frontend  React 19 + Vite, CSS na mão, sem lib de UI     (tarot, shouldWe)
editor    CodeMirror 6 (xml + css)                        (troca o Ace de 2021)
core      TypeScript puro, sem React, testável sozinho    (src/core/)
sanitiza  DOMPurify
morph     flubber, só para gerar os quadros intermediários (fase 4)
export    gifenc, MediaRecorder                           (fase 5)
teste     Vitest (core) + Playwright (tela)
infra     Docker Compose, nginx, make com menu            (tarot, shouldWe)
```

```
navegador ──▶ nginx ──▶ SPA React
                         ├── src/core     quadros ──▶ modelo ──▶ emissor CSS (flipbook como reserva)
                         ├── src/ui       upload, timeline, preview, editor
                         └── IndexedDB    projetos salvos
```

O `core` não importa React nem toca em `document`. Recebe texto de SVG, devolve modelo
e texto de animação. É o que os testes exercitam, e é o que pode virar pacote npm
depois.

### Versões

Conferidas no npm em 24/09/2026. Node, Docker e nginx seguem o `Portfolio_tracker_3`.
`jsdom` (30) roda os testes de DOM do Vitest; o `happy-dom` foi descartado (fase 1).

| Peça | Versão | Nota |
|---|---|---|
| Node | **26** (`node:26-alpine`) | Mesma dos irmãos |
| TypeScript | **7.0** | Já nasce com `moduleResolution: bundler` |
| nginx | **1.31** (`nginx:1.31-alpine`) | |
| React | 19.3 | |
| Vite | 8.3 | `@vitejs/plugin-react` 6 |
| Vitest | 5.0 | |
| CodeMirror | `codemirror` 6.0, `@codemirror/view` 6.43, `lang-html` 6.4, `theme-one-dark` 6.1 | Substitui o Ace 1.4.12 de 2021. `lang-html` no lugar de `lang-xml` + `lang-css`: ele já realça o CSS de dentro do `<style>` |
| DOMPurify | 3.4 | Funciona com jsdom e com os navegadores; **não com happy-dom** (não sanitiza) |
| flubber | 0.4.2 | Sem release recente. Funciona nos três motores e no Node; sem tipos, então há um `flubber.d.ts` local. Amostra os paths em pontos: a curva vira polígono fino |
| svgpath | 2.6 | Lê o `d` (absoluto, `S` e `T` desdobrados); tem tipos |
| gifenc | 1.0.3 | |
| Playwright | 1.63 | A imagem `mcr.microsoft.com/playwright` precisa ser da mesma versão |

- Nada roda no host além de `docker`, `make` e `git`. `make` sozinho abre o menu.
- Um compose, perfis `dev`, `prod`, `tools` e `e2e`, containers `svganim-*`, com
  `name: svganim` fixo para rede e volumes não herdarem o nome da pasta.
- Portas: dev em `5176` (tarot 5173, shouldWe 5174, cripto 5175), prod em
  `127.0.0.1:8085` atrás do nginx de borda da VPS.
- Não tem volume de dados: o compose não guarda estado, o navegador guarda.
- Dependência nova entra por `make frontend-add PKG=...`, que roda `npm install` dentro
  do container e recria o volume anônimo de `node_modules`.
- Cada fase fecha com um teste que roda em `make test` (core) ou `make e2e` (tela).

---

## Decisões

As que moldam o resto.

**O quadro é um documento, não um pedaço da página.** Cada SVG enviado é lido com
`DOMParser`, sanitizado e guardado como árvore própria. Nada é injetado no DOM da
página só para consultar um id. Isso mata os bugs 3 e 6 pela raiz.

**O modelo guarda fatos por quadro; os emissores formatam.** Uma propriedade animada é
uma lista `[{ quadro, valor }]`, não um array solto. Um quadro sem a propriedade
continua ocupando sua posição. CSS e a reserva (flipbook) saem do mesmo
modelo, então mudar de formato não muda o significado.

**Transform vem de um parser com gramática, não de regex solta.** O core lê translate,
rotate, scale, skew e matrix na ordem em que aparecem, sem DOM. O `transform.baseVal` do
navegador não serve de base porque nem jsdom o tem; em vez disso o e2e compara o
parser com ele, nos três motores. A rotação sai como
`translate(cx,cy) rotate(a) translate(-cx,-cy)` com `transform-origin: 0 0`, o que
dispensa `getBBox` e `transform-box: fill-box`, a origem dos bugs de "centro de
rotação" dos últimos commits de 2021. Se todos os quadros usam as mesmas funções, elas
saem como funções (0 a 360 dá uma volta); se não, saem como `matrix()`.

**Elemento sem `id` não some em silêncio.** O casamento entre quadros é por `id`,
como antes. O que não casa vira aviso na tela ("12 elementos sem id não serão
animados") e a fase 3 oferece casar por posição na árvore.

**O preview e o export usam o mesmo texto.** O que o editor mostra é exatamente o que
o preview toca e o que o botão de baixar entrega. Sem caminho paralelo que "quase
igual". (Uma exceção: quando o sistema pede menos movimento, a prévia é gerada sem o `@media`
que o arquivo leva, senão a prévia nunca tocaria; ver fase 4.) A prévia é esse texto carregado como documento num `<iframe sandbox="allow-same-origin">`
(sem `allow-scripts`): nenhum script roda, nem o que o usuário escrever no editor, e o
app ainda alcança o documento para pausar e, na fase 3, posicionar a animação.

**Sem backend, sem conta, sem telemetria.** SVG enviado não sai do navegador. Se a IA
da fase 7 entrar, é opt-in explícito, com a chave do próprio usuário.

**O código de 2021 saiu da árvore, não do histórico.** Foi removido ao fim da fase 2,
depois de uma comparação lado a lado. O histórico do git guarda os 51 MB do Ace, e não
vou reescrever histórico para tirá-los.

**A saída é SVG + CSS, sem JavaScript.** O arquivo baixado é um `.svg` com `<style>`
dentro. Funciona como `<img>`, como fundo de CSS e aberto direto, e não precisa de
CSP que permita script. O sanitizador continua tirando `<script>` de tudo que entra,
e o emissor nunca escreve um. O JS do app (preview, timeline) não vai para a saída.

**Suporte de navegador é medido, não presumido.** Animar `d` em CSS (`d: path()`)
depende de o navegador aceitar `d` como propriedade. Medido em 25/09/2026
([compat.md](roadmap/compat.md)): Chromium e Firefox animam, **o WebKit não**. O resto
(cor, geometria, transform, opacidade) anima nos três. A reserva para o WebKit é o
**flipbook**, ainda CSS: os quadros intermediários viram elementos e `@keyframes` de
`visibility` mostram um de cada vez. `@supports (d: path(...))` pode levar as duas
versões num arquivo só.

**Só CSS: nada de SMIL.** O SMIL (`<animate>`) anima o `d` nos três motores, mas não é
CSS e o CSS não consegue desligá-lo, então não respeita `prefers-reduced-motion`. Fica
fora do produto, não só da saída padrão.

---

## Modelo

```
project ── frame (ordem, nome, árvore SVG sanitizada)
   │
   └─ animation (duração, atraso, direção, iterações, fill)
        └─ track (elemento por id × propriedade)
             └─ key (quadro, valor, easing, duração relativa)
```

- **Track é a unidade.** Um elemento com `d` e `fill` animados tem duas tracks. Só
  entra track cujo valor muda entre quadros.
- **Key guarda o valor cru** (string do SVG), não o formatado. Emissor decide como
  escrever.
- **Projeto salvo é JSON** (`.svganim.json`) com os SVGs dentro. Abre em qualquer
  máquina, sem servidor.

---

## Em aberto

- **Domínio de produção.** Sugestão: `svganim.paulonavarro.com`. Ou só GitHub Pages,
  já que não há backend.
- **Nome do app.** "svgAnimator" ainda é o nome do repo, mas há vários com esse nome.
- **Licença.** MIT é o padrão, mas o projeto embute fluxo que vai virar biblioteca.
  Decidir antes da fase 6.
- **IA (fase 7):** chave do usuário guardada no navegador, ou um proxy mínimo no
  servidor. O primeiro é mais simples e não muda o "sem backend"; o segundo esconde a
  chave mas contradiz a decisão acima.
