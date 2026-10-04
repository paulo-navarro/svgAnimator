import { expect, test } from '@playwright/test'

// Tabela 1.13: em que motores o CSS anima o quê. Mede, não afirma: só o controle
// (opacity) precisa passar, para provar que a medição funciona. O resultado sai numa
// linha `COMPAT` por motor, e `roadmap/compat.md` é escrito a partir dela (`./menu compat`).
//
// Cada caso pausa a animação a 25% (linear) e mede a geometria de verdade:
//  - interpolou: o valor ficou no meio do caminho
//  - não interpolou: ficou no valor de partida (propriedade sem suporte, ou salto discreto)

const html = (id: string, shape: string, keyframes: string) => `
  <svg width="100" height="100" viewBox="0 0 100 100">
    <style>
      @keyframes k_${id} { ${keyframes} }
      #${id} { animation: k_${id} 4s linear -1s paused both; }
    </style>
    ${shape}
  </svg>`

const cases: Record<string, { markup: string; measure: (el: SVGGraphicsElement) => number; expected: number; note: string }> = {
  opacity: {
    markup: html('t', '<rect id="t" width="10" height="10"/>', 'from { opacity: 0 } to { opacity: 1 }'),
    measure: (el) => Number(getComputedStyle(el).opacity),
    expected: 0.25,
    note: 'controle',
  },
  d_same: {
    markup: html('t', '<path id="t" d="M 0 0 L 10 0 L 10 10 Z"/>', "from { d: path('M 0 0 L 10 0 L 10 10 Z') } to { d: path('M 0 0 L 30 0 L 30 10 Z') }"),
    measure: (el) => el.getBBox().width,
    expected: 15,
    note: 'd: path() entre paths com os mesmos comandos',
  },
  d_mixed_case: {
    markup: html('t', '<path id="t" d="M 0 0 L 10 0 L 10 10 Z"/>', "from { d: path('M 0 0 L 10 0 L 10 10 Z') } to { d: path('m 0 0 l 30 0 l 0 10 z') }"),
    measure: (el) => el.getBBox().width,
    expected: 15,
    note: 'd: path() entre M L L Z e m l l z (relativo)',
  },
  d_different: {
    markup: html('t', '<path id="t" d="M 0 0 L 10 0 L 10 10 Z"/>', "from { d: path('M 0 0 L 10 0 L 10 10 Z') } to { d: path('M 0 0 L 30 0 L 30 10 L 0 10 Z') }"),
    measure: (el) => el.getBBox().width,
    expected: 15,
    note: 'd: path() entre comandos diferentes (não deve interpolar)',
  },
  cx: {
    markup: html('t', '<circle id="t" cx="10" cy="50" r="5"/>', 'from { cx: 10px } to { cx: 50px }'),
    measure: (el) => el.getBBox().x + 5,
    expected: 20,
    note: 'cx com unidade',
  },
  x: {
    markup: html('t', '<rect id="t" x="0" y="0" width="10" height="10"/>', 'from { x: 0px } to { x: 40px }'),
    measure: (el) => el.getBBox().x,
    expected: 10,
    note: 'x com unidade',
  },
  transform_list: {
    markup: html('t', '<rect id="t" width="10" height="10"/>', 'from { transform: translate(0px, 0px) } to { transform: translate(40px, 0px) }'),
    measure: (el) => el.getBoundingClientRect().left,
    expected: 10,
    note: 'transform com funções iguais',
  },
  r: {
    markup: html('t', '<circle id="t" cx="50" cy="50" r="5"/>', 'from { r: 5px } to { r: 25px }'),
    measure: (el) => el.getBBox().width,
    expected: 20,
    note: 'r (círculo) com unidade',
  },
  width: {
    markup: html('t', '<rect id="t" x="0" y="0" width="10" height="10"/>', 'from { width: 10px } to { width: 50px }'),
    measure: (el) => el.getBBox().width,
    expected: 20,
    note: 'width (retângulo) com unidade',
  },
  height: {
    markup: html('t', '<rect id="t" x="0" y="0" width="10" height="10"/>', 'from { height: 10px } to { height: 50px }'),
    measure: (el) => el.getBBox().height,
    expected: 20,
    note: 'height (retângulo) com unidade',
  },
  rx: {
    markup: html('t', '<rect id="t" x="0" y="0" width="60" height="60" rx="0"/>', 'from { rx: 0px } to { rx: 20px } '),
    measure: (el) => Number(getComputedStyle(el).rx.replace('px', '')),
    expected: 5,
    note: 'rx (cantos arredondados)',
  },
  stop_color: {
    markup: `<svg width="100" height="100"><defs><linearGradient id="g"><stop id="t" offset="0" style="stop-color:rgb(255,0,0)"/><stop offset="1" style="stop-color:rgb(0,0,0)"/></linearGradient></defs>
      <style>@keyframes k_t { from { stop-color: rgb(255,0,0) } to { stop-color: rgb(0,0,255) } } #t { animation: k_t 4s linear -1s paused both; }</style><rect width="10" height="10" fill="url(#g)"/></svg>`,
    measure: (el) => Number(/rgb\((\d+)/.exec(getComputedStyle(el).stopColor)?.[1] ?? -1),
    expected: 191,
    note: 'stop-color de gradiente',
  },
  x1: {
    markup: html('t', '<line id="t" x1="0" y1="0" x2="10" y2="0" stroke="#fff"/>', 'from { x1: 0px } to { x1: 40px }'),
    measure: (el) => el.getBBox().x,
    expected: 10,
    note: 'x1 (linha): não existe como propriedade CSS',
  },
  transform_none: {
    markup: html('t', '<rect id="t" width="10" height="10"/>', 'from { transform: none } to { transform: translate(40px, 0px) }'),
    measure: (el) => el.getBoundingClientRect().left,
    expected: 10,
    note: 'transform: none contra uma função (none vale como identidade)',
  },
}

test('quais propriedades o CSS anima neste motor', async ({ page, browserName, browser }) => {
  const results: Record<string, { interpolated: boolean; measured: number; expected: number; note: string }> = {}

  for (const [name, c] of Object.entries(cases)) {
    await page.setContent(`<body style="margin:0">${c.markup}</body>`)
    const measured = await page.evaluate(
      async ({ measure }) => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
        const fn = new Function(`return (${measure})`)() as (el: SVGGraphicsElement) => number
        return fn(document.getElementById('t') as unknown as SVGGraphicsElement)
      },
      { measure: c.measure.toString() },
    )
    results[name] = { interpolated: Math.abs(measured - c.expected) < Math.max(0.05, c.expected * 0.02), measured, expected: c.expected, note: c.note }
  }

  // Flipbook (reserva do WebKit): `visibility` com `step-end` liga um elemento só numa fatia do tempo.
  // Fatia de 50% a 75% de 4 s: medido a 25% (antes), 60% (dentro) e 90% (depois).
  await page.setContent(`<body style="margin:0"><svg width="100" height="100" viewBox="0 0 100 100">
    <style>
      @keyframes fb { 0% { visibility: hidden; animation-timing-function: step-end } 50% { visibility: visible; animation-timing-function: step-end } 75% { visibility: hidden } 100% { visibility: hidden } }
      .f { animation: fb 4s linear paused both; }
    </style>
    <rect id="a" class="f" style="animation-delay:-1s" width="10" height="10"/>
    <rect id="b" class="f" style="animation-delay:-2.4s" width="10" height="10"/>
    <rect id="c" class="f" style="animation-delay:-3.6s" width="10" height="10"/></svg></body>`)
  const flip = await page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))
    return ['a', 'b', 'c'].map((id) => getComputedStyle(document.getElementById(id)!).visibility)
  })
  results.flipbook = { interpolated: flip.join(',') === 'hidden,visible,hidden', measured: flip.filter((v) => v === 'visible').length, expected: 1, note: `flipbook: visibility com step-end (${flip.join(', ')})` }

  // A regra @supports (não só a API CSS.supports).
  await page.setContent(`<body><style>@supports (d: path("M 0 0 L 10 10 Z")) { #s { fill: rgb(0, 128, 0) } }</style><svg width="10" height="10"><rect id="s" width="10" height="10" fill="rgb(255,0,0)"/></svg></body>`)
  const atRule = await page.evaluate(() => getComputedStyle(document.getElementById('s')!).fill)
  results.supports_rule = { interpolated: atRule === 'rgb(0, 128, 0)', measured: atRule === 'rgb(0, 128, 0)' ? 1 : 0, expected: 1, note: '@supports (d: path(...)) como regra CSS' }

  // Reduced motion dentro de um SVG: `@media` no próprio <style> do SVG vale?
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setContent(`<body><svg width="10" height="10"><style>@media (prefers-reduced-motion: reduce) { #m { fill: rgb(0, 128, 0) } }</style><rect id="m" width="10" height="10" fill="rgb(255,0,0)"/></svg></body>`)
  const reduced = await page.evaluate(() => getComputedStyle(document.getElementById('m')!).fill)
  results.reduced_motion_media = { interpolated: reduced === 'rgb(0, 128, 0)', measured: reduced === 'rgb(0, 128, 0)' ? 1 : 0, expected: 1, note: '@media (prefers-reduced-motion) dentro do <style> do SVG' }
  await page.emulateMedia({ reducedMotion: 'no-preference' })

  // Dá para servir o CSS de `d` só a quem entende, num arquivo único? `@supports (d: path(...))`.
  const supports = await page.evaluate(() => CSS.supports('d', "path('M 0 0 L 10 10 Z')"))
  results.supports_d = { interpolated: supports, measured: Number(supports), expected: 1, note: 'CSS.supports("d", "path(...)")' }

  console.log(`COMPAT ${JSON.stringify({ browser: browserName, version: browser.version(), results })}`)
  expect(results.opacity.interpolated, 'o controle (opacity) tem que animar, senão a medição não vale').toBe(true)
})
