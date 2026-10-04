# Fase 4 — Morph e reserva ✅

A saída continua sendo SVG + CSS, sem JavaScript. Esta fase faz o morph de path funcionar
quando os paths não combinam, e entrega a reserva para o WebKit, que não anima `d` em CSS
([compat.md](compat.md)): o **flipbook**.

**SMIL ficou fora do produto.** Não é JavaScript, mas também não é CSS, e o CSS não o
desliga, então não respeitaria `prefers-reduced-motion`. A ferramenta é de animação CSS.

## Tarefas

- [x] **4.1** Interpolação de path na hora de gerar, nunca no arquivo baixado. Mesma
      estrutura: uma conta simples sobre os números do path, que preserva as curvas
      (`svgpath` lê o `d`; arcos mantêm a bandeira do ponto mais próximo). Estruturas
      diferentes: `flubber`, que amostra os dois em pontos. Nas pontas ficam os paths
      originais. O número de passos por trecho é ajustável (2 a 100, padrão 12)
- [x] **4.2** Onde a estrutura muda, o CSS nativo ganha keyframes só de `d`, lineares,
      espaçados no tempo pelo **inverso do easing** do trecho (`ease-in` junta os passos no
      fim), de modo que o movimento siga o easing. Relativo e absoluto se casam
- [x] **4.3** Propriedades novas, todas medidas nos três motores: `r`, `width`, `height` e
      `stop-color` (`rx` já estava). **Ficam de fora, por não serem propriedades CSS:**
      `x1`/`y1`/`x2`/`y2` de `<line>`, `points` de polígono e `offset` de gradiente
- [x] **4.4** Saída compacta (opção): o CSS numa linha, sem espaço que não faz falta. No
      lugar do SVGO, ver "O que a verificação achou"
- [x] **4.5** `@media (prefers-reduced-motion: reduce)` no CSS gerado, ligado por padrão:
      desliga a animação de todos os elementos, inclusive as cópias do flipbook, e sobra o
      primeiro quadro. Vale dentro do SVG nos três motores
- [x] **4.6** Tamanho do arquivo à vista no editor, e aviso acima de 200 KB
- [x] **4.7** Testes por motor (`e2e/paths.spec.ts`, 41 casos): a saída é gerada no
      navegador, pausada em pontos fixos, e mede-se o que está visível. Cobre flipbook,
      reserva, CSS nativo, direção reversa e vai-e-volta, movimento reduzido, saída compacta
      e o SVG solto dentro de um `<img>`
- [x] **4.8** **Flipbook** (o `d` do WebKit, ainda em CSS): cada passo vira uma cópia do
      elemento, escondida por atributo, e `@keyframes` de `visibility` mostram uma por vez.
      O elemento original é o primeiro passo. As outras propriedades do elemento (cor,
      transform...) animam em todas as cópias por uma animação principal compartilhada. No
      máximo 300 cópias por elemento (avisa e reduz os passos)
- [x] **4.9** ~~SMIL~~ Removido do plano, ver acima
- [x] **4.10** Seletor "Forma do path": **CSS nativo** (padrão), **Flipbook** e **CSS com
      reserva** (um arquivo só: `d` nativo dentro de `@supports (d: path(...))`, flipbook
      fora dele). Cada opção diz onde funciona e o que custa
- [ ] **4.11** Conferir num Safari real (macOS ou iOS): o Playwright WebKit não é o Safari

## Pronto quando

Um path de estrutura diferente do outro (triângulo virando forma com curvas) anima sem
saltar, e o `.svg` baixado, aberto num `<img>`, anima a forma em Chromium, Firefox **e
WebKit** (por flipbook, no último), sem `<script>`, sem `<animate>`.

`make test`: 193 testes. `make e2e`: 246 casos (82 por motor), 2 pulados de propósito: o `d`
nativo no WebKit e o `<img>` do download no WebKit em Linux (ver *O que a verificação achou*).

## O que a verificação achou

- **A medição mudou o desenho.** A primeira ideia do flipbook usava `step-end` nos keyframes de
  `visibility`. Ao pensar na direção reversa, o navegador **inverte a função de tempo**, e
  `step-end` invertido esconde a fatia inteira. O CSS gerado então não usa `step-end`:
  cada fatia é `hidden`, sobe a `visible` numa folga de 0,001% do tempo, fica, e desce do
  mesmo jeito, sempre entre valores iguais ou numa rampa mínima. Funciona nas duas
  direções; testado em normal, reverso e vai-e-volta, nos três motores.
- **No WebKit, o `@media` de movimento reduzido desligava a animação dentro de um `<img>`.**
  Parecia defeito do flipbook (área branca constante); era o WebKit em Linux lendo a
  preferência do sistema, ligada no container, enquanto o Playwright só a emula na página.
  Sem a regra, o flipbook anima no `<img>` do WebKit (3200 → 4600 → 7400 → 10200 pixels). A
  regra funcionou como deve. O teste de `<img>` gera sem ela, e o `@media` tem teste à
  parte, na página, que prova que desliga tudo.
- **Os snapshots da fase 1 mudaram só no `@media` acrescentado**, conferido por `diff`
  antes de aprovar (a animação em si ficou idêntica byte a byte).
- **O flubber é CommonJS no Node e ES no navegador,** então a importação tenta os dois. Não
  tem tipos: há um `flubber.d.ts` local. `svgpath` não expõe os segmentos, só `iterate`.
- **O aviso `path-mismatch` mudou de lugar.** Antes vinha de qualquer diferença de
  estrutura; agora só aparece quando o app **não** consegue interpolar. Quando consegue, o
  aviso é `path-morphed` (informativo: "a curva vira polígono fino").
- **SVGO ficou de fora de propósito.** Ele renomeia e junta `id`s e mexe no `<style>`, o
  que quebra o que esta fase gera (cópias com `id`, seletores por `id`). Em vez dele há o
  modo compacto, que só tira espaço e o último `;` de cada bloco, com teste de que o CSS é o
  mesmo tirando o espaço.
- **`x1`/`y1` de `<line>` não animam em CSS em motor nenhum,** e `points` de polígono
  também não é propriedade CSS. Ficam sem animação (para linha, dá para usar um `<path>`).
- **O `@media` de movimento reduzido desligava a prévia de quem tem essa preferência.** O
  e2e antigo ("a prévia começa pausada" e depois toca) quebrou: com a regra ligada por padrão,
  a animação da prévia nunca rodava para essa pessoa, nem apertando "Tocar". Agora, **só quando o
  sistema pede menos movimento**, a prévia é gerada sem a regra. O texto do editor e o arquivo
  baixado continuam com ela. É a única exceção ao "a prévia é o mesmo texto que se baixa" (ROADMAP),
  e ela aparece na nota da cena.
- **Uma correção minha piorou o uso, e o e2e antigo pegou.** Para tirar o vazio preto embaixo da
  cena, eu a fiz crescer junto com o painel de ajustes; o painel ficou mais alto que a cena e a
  linha do tempo desceu de y≈600 para y≈860, fora dos 720 px de um notebook. Voltei a cena a
  400 px e o painel de ajustes agora rola por dentro.

## Limites conhecidos

- **Nas pontas de um trecho interpolado pelo app, a forma pula de curva para polígono.** As
  pontas são os paths originais (com curvas) e os passos do meio vêm do flubber (polígonos);
  o CSS não interpola entre estruturas diferentes, então troca no meio do primeiro e do
  último intervalo. Com 12 passos e amostragem fina fica imperceptível, mas com poucos passos
  a faceta aparece.
- **No CSS nativo, o easing do trecho vale também para o primeiro intervalo do `d`** (do
  quadro ao primeiro passo), porque o easing é do bloco. Erro de um passo em doze.
- **O flubber trata o path como forma fechada por amostragem:** path aberto e vários
  subpaths funcionam, mas o casamento entre eles pode não ser o que o desenho pede. É a
  parte mais "de olho" do morph; a orientação e a rotação inicial dos pontos ficam com ele.
- **Flipbook em muitos elementos multiplica o arquivo:** cada elemento com `d` vira até 300
  cópias. O tamanho aparece no editor e passa de 200 KB gera aviso.
- **`fill-mode` e várias iterações no flipbook só têm teste de unidade** (o `animation:` sai
  com os valores certos em todas as cópias); no navegador testei normal, reverso e
  vai-e-volta com uma iteração.
- **Safari de verdade continua sem teste** (4.11).
