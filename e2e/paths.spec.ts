import { expect, test, type Page } from '@playwright/test'

// O core gera o SVG dentro do navegador (como no app), a animação é pausada em pontos fixos e
// mede-se o que está VISÍVEL. No flipbook há várias cópias do path: só conta a que está visível.
const CORE = '/src/core/index.ts'

const svgOf = (d: string, extra = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path id="p" d="${d}" style="fill:#fff;${extra}"/></svg>`

// Uma barra que cresce: largura 40, 80 ao fim. Mesma estrutura (M L L L Z).
const bar = (w: number) => svgOf(`M 0 0 L ${w} 0 L ${w} 10 L 0 10 Z`)
// Estruturas diferentes: triângulo (M L L Z, 40 de largura) e uma forma com curvas (M C C L Z, 80 de largura).
const tri = svgOf('M 0 0 L 40 0 L 40 40 Z')
const curvy = svgOf('M 0 0 C 0 0, 80 0, 80 0 C 80 40, 80 40, 80 40 L 0 40 Z')

interface Sample {
  at: number
  /** Larguras dos paths visíveis. */
  widths: number[]
  running: number
}

async function sample(page: Page, frames: string[], options: Record<string, unknown>, fractions: number[]): Promise<{ samples: Sample[]; css: string; copies: number }> {
  await page.goto('/')
  await page.waitForSelector('h1')
  return page.evaluate(
    async ({ core, frames, options, fractions }) => {
      const { parseFrame, buildAnimation } = await import(/* @vite-ignore */ core)
      const parsed = frames.map((text: string, i: number) => parseFrame(text, `f${i}.svg`).frame)
      const result = buildAnimation(parsed, { timing: 'linear', duration: 1, ...options })

      const box = document.createElement('div')
      box.innerHTML = result.svg
      document.body.append(box)
      const paths = [...box.querySelectorAll('path')] as SVGPathElement[]
      const animations = document.getAnimations()
      animations.forEach((a) => a.pause())

      const samples = fractions.map((at: number) => {
        animations.forEach((a) => (a.currentTime = at * 1000))
        const visible = paths.filter((p) => getComputedStyle(p).visibility === 'visible')
        return { at, widths: visible.map((p) => Math.round(p.getBBox().width * 10) / 10), running: animations.length }
      })
      return { samples, css: result.css as string, copies: paths.length }
    },
    { core: CORE, frames, options, fractions },
  )
}

const one = (s: Sample) => {
  expect(s.widths, `visíveis a ${s.at}`).toHaveLength(1)
  return s.widths[0]
}

test.describe('flipbook: funciona em todos os motores', () => {
  const options = { pathMode: 'flipbook', morphSteps: 4 }

  test('a forma anda em degraus, um passo visível por vez', async ({ page }) => {
    const { samples, copies } = await sample(page, [bar(40), bar(80)], options, [0.1, 0.3, 0.55, 0.8])
    expect(copies).toBe(5) // o original + 4
    // Passos em 0, 25, 50, 75 e 100%: larguras 40, 50, 60, 70, 80.
    expect(samples.map(one)).toEqual([40, 50, 60, 70])
  })

  test('na direção reversa, o percurso é o inverso', async ({ page }) => {
    const { samples } = await sample(page, [bar(40), bar(80)], { ...options, direction: 'reverse' }, [0.1, 0.3, 0.55, 0.8])
    expect(samples.map(one)).toEqual([70, 60, 50, 40])
  })

  test('em vai-e-volta, a segunda volta desce', async ({ page }) => {
    await page.goto('/')
    const widths = await page.evaluate(
      async ({ core, frames }) => {
        const { parseFrame, buildAnimation } = await import(/* @vite-ignore */ core)
        const r = buildAnimation(frames.map((t: string, i: number) => parseFrame(t, `f${i}.svg`).frame), { timing: 'linear', duration: 1, pathMode: 'flipbook', morphSteps: 4, direction: 'alternate' })
        const box = document.createElement('div')
        box.innerHTML = r.svg
        document.body.append(box)
        const anims = document.getAnimations()
        anims.forEach((a) => a.pause())
        return [0.1, 1.1, 1.55].map((t) => {
          anims.forEach((a) => (a.currentTime = t * 1000))
          return (([...box.querySelectorAll('path')] as SVGPathElement[]).filter((p) => getComputedStyle(p).visibility === 'visible').map((p) => p.getBBox().width))
        })
      },
      { core: CORE, frames: [bar(40), bar(80)] },
    )
    // Ida: 40 (a 10%). Volta: a 1,1 s a animação está em 90% do percurso (fatia 75-100 => 70); a 1,55 s, em 45% (fatia 25-50 => 50).
    expect(widths.map((w) => w[0])).toEqual([40, 70, 50])
  })

  test('estruturas diferentes: o flubber gera os passos do meio', async ({ page }) => {
    const { samples } = await sample(page, [tri, curvy], { ...options, morphSteps: 6 }, [0.05, 0.5, 0.95])
    const [start, middle, end] = samples.map(one)
    expect(start).toBeCloseTo(40, 0)
    expect(middle).toBeGreaterThan(50)
    expect(middle).toBeLessThan(70)
    expect(end).toBeGreaterThan(65)
  })

  test('as outras propriedades do elemento animam junto, em qualquer cópia visível', async ({ page }) => {
    await page.goto('/')
    const fills = await page.evaluate(
      async ({ core, frames }) => {
        const { parseFrame, buildAnimation } = await import(/* @vite-ignore */ core)
        const r = buildAnimation(frames.map((t: string, i: number) => parseFrame(t, `f${i}.svg`).frame), { timing: 'linear', duration: 1, pathMode: 'flipbook', morphSteps: 4 })
        const box = document.createElement('div')
        box.innerHTML = r.svg
        document.body.append(box)
        const anims = document.getAnimations()
        anims.forEach((a) => a.pause())
        return [0.1, 0.8].map((t) => {
          anims.forEach((a) => (a.currentTime = t * 1000))
          const visible = ([...box.querySelectorAll('path')] as SVGPathElement[]).filter((p) => getComputedStyle(p).visibility === 'visible')
          return visible.map((p) => getComputedStyle(p).fill)
        })
      },
      { core: CORE, frames: [svgOf('M 0 0 L 40 0 L 40 10 L 0 10 Z', 'fill:#ff0000'), svgOf('M 0 0 L 80 0 L 80 10 L 0 10 Z', 'fill:#0000ff')] },
    )
    // A 10% o fill está a 10% do caminho de vermelho a azul; a 80%, a 80%. Em cópias diferentes.
    const red = (s: string) => Number(/rgb\((\d+)/.exec(s)![1])
    expect(fills[0]).toHaveLength(1)
    expect(fills[1]).toHaveLength(1)
    expect(red(fills[0][0])).toBeGreaterThan(200)
    expect(red(fills[1][0])).toBeLessThan(80)
  })

  test('sem CSS de animação (movimento reduzido), só o primeiro quadro aparece', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' })
    const page = await context.newPage()
    const { samples } = await sample(page, [bar(40), bar(80)], options, [0.6])
    expect(samples[0].running).toBe(0) // o @media desligou todas as animações
    expect(samples[0].widths).toEqual([40])
    await context.close()
  })

  test('sem reduced-motion, as animações existem', async ({ page }) => {
    const { samples } = await sample(page, [bar(40), bar(80)], options, [0.6])
    expect(samples[0].running).toBe(5)
  })

  test('a saída compacta anima igual', async ({ page }) => {
    const { samples, css } = await sample(page, [bar(40), bar(80)], { ...options, compact: true }, [0.1, 0.55])
    expect(css).not.toContain('\n')
    expect(samples.map(one)).toEqual([40, 60])
  })
})

test.describe('CSS com reserva: um arquivo para todos', () => {
  const options = { pathMode: 'fallback', morphSteps: 4 }

  test('onde o navegador anima `d`, é contínuo; onde não, cai no flipbook', async ({ page, browserName }) => {
    const { samples } = await sample(page, [bar(40), bar(80)], options, [0.4])
    // A 40%: nativo interpola 40 + 0,4 * 40 = 56; o flipbook mostra o degrau de 25%, 50.
    const w = samples[0].widths
    if (browserName === 'webkit') expect(w).toEqual([50])
    else expect(w).toEqual([56])
  })

  test('nos dois caminhos há exatamente um path visível', async ({ page }) => {
    const { samples } = await sample(page, [bar(40), bar(80)], options, [0.05, 0.3, 0.6, 0.9])
    for (const s of samples) expect(s.widths).toHaveLength(1)
  })

  test('estruturas diferentes: o nativo usa os passos do app e o WebKit, o flipbook', async ({ page }) => {
    const { samples } = await sample(page, [tri, curvy], { ...options, morphSteps: 6 }, [0.5])
    expect(samples[0].widths).toHaveLength(1)
    expect(samples[0].widths[0]).toBeGreaterThan(50)
    expect(samples[0].widths[0]).toBeLessThan(70)
  })
})

test.describe('CSS nativo com interpolação de estruturas diferentes', () => {
  test('onde o navegador anima `d`, a forma passa pelo meio em vez de saltar', async ({ page, browserName }) => {
    test.skip(browserName === 'webkit', 'o WebKit não anima `d` em CSS: é para isso que existe o flipbook')
    const { samples, css } = await sample(page, [tri, curvy], { pathMode: 'native', morphSteps: 8 }, [0.05, 0.5, 0.95])
    expect(css.match(/animation-timing-function: linear;/g)?.length).toBeGreaterThanOrEqual(7)
    const [start, middle, end] = samples.map((s) => s.widths[0])
    expect(start).toBeCloseTo(40, 0)
    expect(middle).toBeGreaterThan(50)
    expect(middle).toBeLessThan(70)
    expect(end).toBeGreaterThan(70)
  })
})

test.describe('como <img>, sem JavaScript nem app', () => {
  for (const pathMode of ['flipbook', 'fallback'] as const) {
    test(`${pathMode}: o SVG solto anima a forma`, async ({ page, browser }) => {
      await page.goto('/')
      const svg = await page.evaluate(
        async ({ core, frames, pathMode }) => {
          const { parseFrame, buildAnimation } = await import(/* @vite-ignore */ core)
          // Sem o @media de movimento reduzido: dentro de um <img> o WebKit em Linux enxerga a preferência ligada
          // (o Playwright só a emula na página) e a regra desligaria a animação, que é o que ela deve fazer.
          return buildAnimation(frames.map((t: string, i: number) => parseFrame(t, `f${i}.svg`).frame), { duration: 1, pathMode, morphSteps: 8, timing: 'linear', reducedMotion: false }).svg as string
        },
        { core: CORE, frames: [bar(20), bar(90)], pathMode },
      )
      expect(svg).not.toMatch(/<script|<animate\b|<set\b/)

      const other = await (await browser.newContext()).newPage()
      await other.route('http://svg.test/a.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body: svg }))
      await other.route('http://svg.test/page.html', (r) =>
        r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#000"><img src="/a.svg" width="400" height="400"></body>' }),
      )
      await other.goto('http://svg.test/page.html')
      await other.waitForLoadState('load')
      // Contagem de pixels brancos ao longo do tempo: a barra cresce, então o total muda.
      const whites: number[] = []
      for (let i = 0; i < 5; i++) {
        const shot = await other.screenshot({ clip: { x: 0, y: 0, width: 400, height: 400 } })
        whites.push(
          await other.evaluate(async (b64) => {
            const img = new Image()
            img.src = `data:image/png;base64,${b64}`
            await img.decode()
            const c = document.createElement('canvas')
            c.width = img.width
            c.height = img.height
            const ctx = c.getContext('2d')!
            ctx.drawImage(img, 0, 0)
            const { data } = ctx.getImageData(0, 0, c.width, c.height)
            let n = 0
            for (let k = 0; k < data.length; k += 4) if (data[k] > 200 && data[k + 1] > 200 && data[k + 2] > 200) n++
            return n
          }, shot.toString('base64')),
        )
        await other.waitForTimeout(170)
      }
      expect(new Set(whites).size, `áreas brancas ao longo do tempo: ${whites.join(', ')}`).toBeGreaterThan(1)
      await other.context().close()
    })
  }
})
