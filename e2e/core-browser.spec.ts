import { expect, test, type Page } from '@playwright/test'

// O core roda aqui como roda no app: o Vite serve os módulos, e a página os importa.
// Assim o que os testes de Vitest (jsdom) afirmam é conferido em Chromium, Firefox e WebKit.
const CORE = '/src/core/index.ts'
const TRANSFORM = '/src/core/transform.ts'

async function open(page: Page) {
  await page.goto('/')
  await page.waitForSelector('h1')
}

test.describe('parser de transform contra o do navegador', () => {
  const cases = [
    'translate(10,20)',
    'translate(10 20)',
    'translate(7)',
    'rotate(90)',
    'rotate(30 10 20)',
    'rotate(30,10,20)',
    'scale(2)',
    'scale(2,3) translate(5)',
    'translate(5) scale(2,3)',
    'skewX(30) skewY(10)',
    'matrix(1,2,3,4,5,6)',
    'translate(1) rotate(45,5,5) scale(.5)',
    'rotate(1e1)',
    'translate(-.5,+2)',
  ]

  test('a mesma matriz para cada transform', async ({ page }) => {
    await open(page)
    const rows = await page.evaluate(
      async ({ path, list }) => {
        const t = await import(/* @vite-ignore */ path)
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        svg.append(g)
        document.body.append(svg)
        return list.map((text: string) => {
          g.setAttribute('transform', text)
          const m = g.transform.baseVal.consolidate()?.matrix
          const ours = t.parseTransform(text)
          return {
            text,
            ours: ours ? t.toMatrix(ours) : null,
            theirs: m ? [m.a, m.b, m.c, m.d, m.e, m.f] : null,
          }
        })
      },
      { path: TRANSFORM, list: cases },
    )

    for (const row of rows) {
      expect(row.ours, row.text).not.toBeNull()
      expect(row.theirs, row.text).not.toBeNull()
      row.ours!.forEach((v: number, i: number) => expect(v, `${row.text} [${i}]`).toBeCloseTo(row.theirs![i], 5))
    }
  })

  test('inválido: o core recusa e o navegador também ignora o atributo', async ({ page }) => {
    await open(page)
    const rows = await page.evaluate(
      async (path) => {
        const t = await import(/* @vite-ignore */ path)
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        svg.append(g)
        document.body.append(svg)
        return ['rotate(1,2)', 'translate(a)', 'spin(3)'].map((text) => {
          g.setAttribute('transform', text)
          return { text, ours: t.parseTransform(text), items: g.transform.baseVal.numberOfItems }
        })
      },
      TRANSFORM,
    )
    for (const row of rows) {
      expect(row.ours, row.text).toBeNull()
      expect(row.items, row.text).toBe(0)
    }
  })
})

test('a limpeza de um SVG hostil vale nos três motores', async ({ page }) => {
  await open(page)
  const out = await page.evaluate(
    async (core) => {
      const { parseFrame, buildAnimation } = await import(/* @vite-ignore */ core)
      const load = async (n: string) => (await fetch(`/src/core/__fixtures__/${n}.svg`)).text()
      const a = parseFrame(await load('hostile-1'), 'hostile-1.svg')
      const b = parseFrame(await load('hostile-2'), 'hostile-2.svg')
      const r = buildAnimation([a.frame, b.frame])
      return { svg: r.svg, codes: a.warnings.map((w: { code: string }) => w.code) }
    },
    CORE,
  )

  expect(out.svg).not.toMatch(/<script/i)
  expect(out.svg).not.toMatch(/foreignObject/i)
  expect(out.svg).not.toMatch(/\bon[a-z]+=/i)
  expect(out.svg).not.toMatch(/alert|javascript:|evil\.test/)
  expect(out.svg).toContain('id="r"')
  expect(out.codes).toEqual(expect.arrayContaining(['sanitized', 'stylesheet-removed']))
})

test.describe('o CSS gerado anima de verdade', () => {
  type Sample = { at: number; cx?: number; fill?: string; w?: number; h?: number; left?: number; centerX?: number; centerY?: number }

  /** Monta os quadros de uma fixture, pausa a animação e mede o elemento em cada ponto (0 a 1). */
  async function sample(page: Page, set: string, frames: number, id: string, points: number[]): Promise<Sample[]> {
    await open(page)
    return page.evaluate(
      async ({ core, set, frames, id, points }) => {
        const { parseFrame, buildAnimation } = await import(/* @vite-ignore */ core)
        const parsed = []
        for (let i = 1; i <= frames; i++) {
          const text = await (await fetch(`/src/core/__fixtures__/${set}-${i}.svg`)).text()
          parsed.push(parseFrame(text, `${set}-${i}.svg`).frame)
        }
        // Linear para o ponto de 25% cair no meio do caminho; o `ease` padrão não cai.
        const result = buildAnimation(parsed, { timing: 'linear', duration: 1 })

        const box = document.createElement('div')
        box.innerHTML = result.svg
        const svg = box.querySelector('svg')!
        svg.setAttribute('width', '200')
        svg.setAttribute('height', '200')
        document.body.append(box)

        const animations = document.getAnimations()
        if (animations.length === 0) throw new Error('nenhuma animação encontrada')
        animations.forEach((a) => a.pause())

        const el = svg.querySelector(`#${id}`) as SVGGraphicsElement
        const s = svg.getBoundingClientRect()
        const scale = s.width / 100
        return points.map((at) => {
          // 100% exato é o começo da iteração seguinte: fica um fio antes.
          animations.forEach((a) => (a.currentTime = Math.min(at, 0.9999) * 1000))
          const r = el.getBoundingClientRect()
          return {
            at,
            fill: getComputedStyle(el).fill,
            w: r.width / scale,
            h: r.height / scale,
            left: (r.left - s.left) / scale,
            centerX: (r.left + r.width / 2 - s.left) / scale,
            centerY: (r.top + r.height / 2 - s.top) / scale,
          }
        })
      },
      { core: CORE, set, frames, id, points },
    )
  }

  test('move: a bola anda de 10 a 90 e troca de cor pelo caminho', async ({ page }) => {
    const s = await sample(page, 'move', 3, 'ball', [0, 0.25, 0.5, 1])
    expect(s[0].centerX).toBeCloseTo(10, 0)
    expect(s[1].centerX).toBeCloseTo(30, 0) // interpolou entre 10 e 50
    expect(s[2].centerX).toBeCloseTo(50, 0)
    expect(s[3].centerX).toBeCloseTo(90, 0)
    expect(s[0].fill).toBe('rgb(255, 0, 0)')
    expect(s[2].fill).toBe('rgb(0, 255, 0)')
  })

  test('spin: o retângulo gira em torno de (50, 50) e o centro não sai do lugar', async ({ page }) => {
    const s = await sample(page, 'spin', 3, 'blade', [0, 0.5, 1])
    // Em pé: 20 x 60. A 45°: caixa quadrada de (20 + 60) * cos 45° = 56,6. A 90°: deitado.
    expect(s[0].w).toBeCloseTo(20, 0)
    expect(s[0].h).toBeCloseTo(60, 0)
    expect(s[1].w).toBeCloseTo(56.57, 0)
    expect(s[1].h).toBeCloseTo(56.57, 0)
    expect(s[2].w).toBeCloseTo(60, 0)
    expect(s[2].h).toBeCloseTo(20, 0)
    for (const p of s) {
      expect(p.centerX).toBeCloseTo(50, 0)
      expect(p.centerY).toBeCloseTo(50, 0)
    }
  })

  test('gap: sem transform no quadro do meio, o retângulo volta para o lugar (bug 2)', async ({ page }) => {
    const s = await sample(page, 'gap', 3, 'r', [0, 0.25, 0.5, 0.75, 1])
    expect(s[0].left).toBeCloseTo(10, 0)
    expect(s[1].left).toBeCloseTo(10, 0)
    expect(s[2].left).toBeCloseTo(10, 0) // o código de 2021 teria 40 aqui
    expect(s[3].left).toBeCloseTo(40, 0)
    expect(s[4].left).toBeCloseTo(70, 0)
  })
})
