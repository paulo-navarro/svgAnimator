# Fase 1 — Core ✅

A ideia do original, sem o DOM da página no meio. Quadros entram como texto, saem CSS.
Cada bug da tabela *Herança* ganha um teste, e os que dava para reproduzir no código de
2021 foram rodados contra ele.

## Tarefas

- [x] **1.1** `parseFrame(text, nome)`: `DOMParser` com `image/svg+xml`. Erro de XML e
      arquivo que não é SVG viram `FrameParseError` com o nome do arquivo. A mensagem
      de detalhe é a do navegador, em inglês, sem tradução
- [x] **1.2** Sanitização com DOMPurify (perfil SVG): sem `<script>`, `on*`, `<style>` e
      `foreignObject`; `href` só para `#fragmento` ou imagem PNG/JPEG/GIF/WebP em base64;
      `url()` de fora some de `style`, `fill`, `stroke`, `filter`, `mask`, `clip-path` e
      `marker-*`. O que saiu volta como aviso `sanitized` (e `stylesheet-removed` para
      `<style>`), com contagem
- [x] **1.3** Limpeza de editor (`inkscape:*`, `sodipodi:*`, `rdf`, `metadata`, `xmlns:*`)
      na árvore do quadro, sem mexer na página e sem gerar aviso
- [x] **1.4** Casamento entre quadros por `id` (`match.ts`). Avisos: sem `id`, `id`
      repetido no quadro (vale o primeiro), ausente em algum quadro, só nos quadros de
      depois
- [x] **1.5** Modelo: `Track = { id, property, keys }` com uma `Key` por quadro. Quadro
      sem a propriedade fica `value: undefined`, na sua posição
- [x] **1.6** Propriedades: `d`, `opacity`, `fill`, `fill-opacity`, `stroke*` (6),
      `x`, `y`, `cx`, `cy`, `rx`, `ry` e `transform`. Estilo inline ganha do atributo
- [x] **1.7** Transform por parser próprio, sem DOM (`transform.ts`), conferido contra o
      `transform.baseVal` de Chromium, Firefox e WebKit em 14 casos. Rotação com centro
      vira `translate rotate translate`, com `transform-origin: 0 0`
- [x] **1.8** Track só existe se o valor muda entre quadros (comparado na forma
      canônica: `rotate(30 10 20)` e `rotate(30,10,20)` são o mesmo valor)
- [x] **1.9** Emissor CSS: `@keyframes` com quadros igualmente espaçados (percentual
      com 4 casas) e uma regra `animation` por elemento. Saída determinística
- [x] **1.10** Escopo por classe do projeto (`svganim-<hash>`), na raiz do SVG. Nomes de
      `@keyframes` levam o mesmo prefixo, então duas animações na mesma página não se
      pisam. Nada de `#original`
- [x] **1.11** Fixtures em `src/core/__fixtures__/`: cinco conjuntos (`move`, `spin`,
      `morph`, `gap`, `hostile`), com estilo do Inkscape e sem
- [x] **1.12** Um teste por linha da tabela *Herança*. Rodados contra o `legacy/`, no
      Chromium: os bugs 2, 5, 6 e 8 reproduzem (o script saiu com o código antigo, na fase 2). O 1 e o 4 são de
      interface e o 3 é latente (hoje dá certo por acaso); o teste novo prova a
      independência, mas não reproduz um defeito antigo
- [x] **1.13** Tabela de compatibilidade em [compat.md](compat.md), medida por
      `make compat` nos três motores

## Pronto quando

`make test` passa (67 testes) e [compat.md](compat.md) diz em que motores o `d` anima
em CSS: **Chromium e Firefox sim, WebKit não**. Passa também: fixtures geram o CSS
esperado (snapshot revisado à mão), quadro sem transform no meio não desalinha os
keyframes, rotação com espaço no lugar de vírgula funciona, SVG com `<script>` sai
limpo, e ids repetidos entre quadros não se contaminam. `make e2e` (24 testes, três
motores) confirma que o CSS gerado anima de verdade: a bola vai de 10 a 90, o
retângulo gira em torno de (50, 50) sem o centro sair do lugar, e o quadro do meio sem
transform volta para a posição inicial.

## O que a verificação achou

- **O WebKit não anima `d` em CSS.** É o dado que a 1.13 existia para dar. Cor,
  geometria, transform e opacidade animam nos três; só o morph de path falha no
  WebKit. SMIL anima o `d` nos três, e `CSS.supports("d", ...)` separa os motores. A
  fase 4 deixou de tratar as reservas como condicionais.
- **happy-dom não serve para testar sanitização.** Com ele o DOMPurify devolvia o
  `onclick` intacto e perdia o `<svg>` da raiz; os testes falharam por isso. Trocado
  por `jsdom`, o ambiente que o DOMPurify suporta. Como jsdom também é um substituto,
  o mesmo conteúdo hostil é conferido nos navegadores reais no e2e.
- **O DOMPurify tira `<use>` por padrão.** O Inkscape usa `<use>` em clones, então
  sumiria parte do desenho. Liberado com `ADD_TAGS`, seguro porque o hook só deixa
  `href` apontar para `#fragmento`.
- **Os snapshots foram lidos linha a linha**, porque o Vitest escreve o arquivo na
  primeira execução e passar não prova nada. Achou-se só forma: o conteúdo do
  `<style>` saía sem indentação. Corrigido.
- **O percentual saía com 6 casas** (`33.333333%`), e um teste pegou. Agora 4, como
  no original.
- **Uma afirmação minha estava errada:** eu disse que `cx: 10` sem unidade era CSS
  inválido no código de 2021. Medido, o Chromium aceita e a bola anda. O core escreve
  `px` porque a especificação pede, mas isso não é um bug reproduzido.
- **`fill:none` sumia no código de 2021:** um `fill` que parte de `none` ficava com o
  0% vazio. Virou a linha 8 da tabela *Herança*.
- **`M L L Z` e `m l l z` interpolam** em Chromium e Firefox, então o aviso
  `path-mismatch` ignora a caixa da letra. Antes disso ele avisaria à toa.
- **`getBBox` some do caminho:** a rotação como `translate rotate translate` dá o
  centro certo sem medir nada, e o e2e mostra o centro do retângulo parado em
  (50, 50) nos três motores.
- **`none` entre quadros vale como identidade** em todos os motores, então o quadro
  sem transform fica como `transform: none` e a animação passa por ali: a 50% do `gap`
  o retângulo está no lugar. O código de 2021 só tinha 0% e 100%, então o deslocaria
  (30 de 60 com easing linear).

## Limites conhecidos

- **Estilo por classe não é lido.** `<style>` é removido com aviso: exportar do
  Inkscape com estilos no elemento (o padrão dele).
- **Herança de propriedade não é resolvida.** Um `fill` definido no `<g>` pai não conta
  para o filho. Quem anima é a propriedade no próprio elemento.
- **Propriedade ausente é "não especificada", não "padrão".** Se o `fill` só aparece
  num quadro, ele não vira track. Só `transform` tem padrão conhecido (identidade).
- **Só se anima o que tem `id`, a partir do primeiro quadro.** Sem `id` ou só nos
  quadros de depois: aviso, sem animação. Casar por posição é da fase 3.
- **Playwright WebKit não é o Safari.** Conferir num Safari real fica na 4.11.
- **A 1.13 mede, não exige.** Só o controle (`opacity`) faz o teste falhar.
