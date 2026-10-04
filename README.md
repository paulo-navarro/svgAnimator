# svgAnimator

Você desenha os quadros no Inkscape, sobe os SVGs, e o svgAnimator descobre o que
mudou entre eles e gera a animação: um SVG com `<style>` e `@keyframes`, CSS puro e
sem JavaScript, inclusive o morph de path (com reserva para o Safari).

Projeto de 2021 sendo reescrito. O código antigo continua no histórico do git
(`git show edd10ea:js/svgAnimator.js`). O plano está em [ROADMAP.md](ROADMAP.md).

## Rodar

Só precisa de `docker`, `bash` e `git`.

```
./menu          # abre o menu
./menu dev        # http://localhost:5176
./menu tests       # Vitest (core)
./menu e2e        # Playwright nos três motores
./menu compat     # mede quais propriedades o CSS anima em cada motor
./menu typecheck
```
