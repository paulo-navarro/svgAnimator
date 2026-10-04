# Compatibilidade — animar com CSS puro

Medido em 26/09/2026 (a primeira versão, de 25/09, cobria só `d`, `cx`, `x` e `transform`) com Playwright 1.63, por `make compat` (`e2e/compat.spec.ts`).
Cada caso pausa a animação a 25% (linear) e mede a geometria de verdade, sem depender
do valor computado que o motor devolve.

| Motor | Versão |
|---|---|
| Chromium | 153.0.8010.12 |
| Firefox | 155.0 |
| WebKit | 26.6 |

| O que anima | Chromium | Firefox | WebKit |
|---|:-:|:-:|:-:|
| `opacity` (controle da medição) | sim | sim | sim |
| `cx`, `x` com unidade | sim | sim | sim |
| `transform` entre listas de mesmas funções | sim | sim | sim |
| `transform: none` contra uma função (vale como identidade) | sim | sim | sim |
| `d: path()` entre paths de mesmos comandos | sim | sim | **não** |
| `d: path()` entre `M L L Z` e `m l l z` | sim | sim | **não** |
| `d: path()` entre comandos diferentes | não | não | não |
| SMIL `<animate attributeName="d">` | sim | sim | sim |
| `CSS.supports("d", "path(...)")` | sim | sim | **não** |
| `@supports (d: path(...))` como regra CSS | sim | sim | **não** |
| Flipbook: `visibility` alternando elementos | sim | sim | sim |
| `@media (prefers-reduced-motion)` dentro do `<style>` do SVG | sim | sim | sim |
| `r`, `width`, `height`, `rx` com unidade | sim | sim | sim |
| `stop-color` de gradiente | sim | sim | sim |
| `x1`, `y1`, `x2`, `y2` de `<line>` | não | não | não (não são propriedades CSS) |

## O que isso decide

1. **O `d` em CSS não anima no WebKit.** Todo o resto que o core gera (cor, geometria,
   transform, opacidade) anima nos três. O morph de path é a exceção.
2. **Comandos diferentes não interpolam em motor nenhum**, como o esperado: o valor
   salta a 50%. É o caso do flubber (fase 4.1).
3. **Relativo e absoluto (`m l l z` contra `M L L Z`) interpolam** onde o `d` funciona,
   então o aviso `path-mismatch` do core ignora a caixa da letra.
4. **SMIL anima o `d` nos três, mas está fora do produto:** não é CSS, e o CSS não o
   desliga, então não respeita `prefers-reduced-motion`. A medição fica como registro.
5. **`@supports (d: path(...))` separa os motores**, tanto pela API (`CSS.supports`) quanto
   como regra CSS: só o WebKit a ignora. Um SVG só pode levar o CSS com `d` para quem
   entende e o flipbook para quem não entende, e é isso que o modo "CSS com reserva" faz.
6. **O flipbook funciona nos três**, com `visibility`. É a reserva do WebKit, ainda em CSS.
7. **`@media (prefers-reduced-motion)` vale dentro do SVG** nos três motores, então o CSS
   gerado pode desligar a própria animação. Nota de teste: dentro de um `<img>`, o WebKit em
   Linux lê a preferência do sistema (ligada no container) e não a que o Playwright emula
   na página; por isso o teste de `<img>` gera o SVG sem essa regra.

## O que esta tabela não diz

- **Playwright WebKit não é o Safari.** É um build do WebKit, e o Safari de verdade
  pode diferir. Antes de fechar a fase 4, conferir num Safari real (macOS ou iOS).
- **Só o controle é afirmado.** O teste falha se `opacity` não anima, para provar que a
  medição funciona; o resto é registrado, não exigido, e a tabela muda quando os
  navegadores mudam. Rodar de novo: `make compat`.
- **Só o mecanismo do flipbook foi medido aqui** (`visibility` com `step-end`). O CSS que o
  app realmente gera não usa `step-end` (ver a fase 4) e é testado à parte, em `e2e/paths.spec.ts`.
