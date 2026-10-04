import { expect, test, type Page } from '@playwright/test'
import { editorText, inline, send } from './helpers.ts'

const path = (d: string) => `<path id="p" d="${d}" style="fill:#fff"/>`
const bar = (name: string, w: number) => inline(name, path(`M 0 0 L ${w} 0 L ${w} 10 L 0 10 Z`))
// Estruturas diferentes: triângulo (M L L Z) e forma com curvas (M C C L Z).
const tri = () => inline('tri.svg', path('M 0 0 L 40 0 L 40 40 Z'))
const curvy = () => inline('curvy.svg', path('M 0 0 C 0 0, 80 0, 80 0 C 80 40, 80 40, 80 40 L 0 40 Z'))

const loadBars = async (page: Page) => {
  await page.goto('/')
  await send(page, [bar('a.svg', 40), bar('b.svg', 80)])
  await expect(page.getByTestId('frame-item')).toHaveCount(2)
}

/** Larguras dos paths visíveis na cena, com a animação pausada no instante dado (em segundos). */
const visibleWidths = (page: Page, seconds: number) =>
  page.evaluate((t) => {
    const doc = (document.querySelector('[data-testid=scene]') as HTMLIFrameElement).contentDocument!
    const anims = doc.getAnimations()
    anims.forEach((a) => {
      a.pause()
      a.currentTime = t * 1000
    })
    return ([...doc.querySelectorAll('path')] as SVGPathElement[]).filter((p) => getComputedStyle(p).visibility === 'visible').map((p) => Math.round(p.getBBox().width))
  }, seconds)

test.describe('modo do path', () => {
  test('o padrão é o CSS nativo: `d` nos keyframes e nenhuma cópia', async ({ page }) => {
    await loadBars(page)
    await expect(page.getByTestId('path-mode')).toHaveValue('native')
    await expect(page.locator('.cm-content')).toContainText("d: path('M 0 0 L 40 0")
    await expect(page.locator('.cm-content')).not.toContainText('__fb')
    await expect(page.getByTestId('path-hint')).toContainText('Safari')
  })

  test('flipbook: cada passo vira um elemento e o `d` sai dos keyframes', async ({ page }) => {
    await loadBars(page)
    await page.getByTestId('morph-steps').fill('4')
    await page.getByTestId('path-mode').selectOption('flipbook')
    await expect(page.locator('.cm-content')).toContainText('id="p__fb4"')
    await expect(page.locator('.cm-content')).not.toContainText("d: path(")
    await expect(page.getByTestId('path-hint')).toContainText('todos os navegadores')
  })

  test('flipbook: na cena, um só path aparece por vez e a largura cresce (em qualquer motor)', async ({ page }) => {
    await loadBars(page)
    await page.getByTestId('morph-steps').fill('4')
    await page.getByTestId('duration').fill('1')
    await page.getByTestId('path-mode').selectOption('flipbook')
    await expect(page.getByTestId('scene')).toBeVisible()
    await expect.poll(async () => (await visibleWidths(page, 0.1)).length).toBe(1)
    const early = await visibleWidths(page, 0.1)
    const late = await visibleWidths(page, 0.9)
    expect(late).toHaveLength(1)
    expect(late[0]).toBeGreaterThan(early[0])
  })

  test('com reserva: os dois caminhos, separados por @supports', async ({ page }) => {
    await loadBars(page)
    await page.getByTestId('path-mode').selectOption('fallback')
    await expect(page.locator('.cm-content')).toContainText("@supports (d: path('M 0 0'))")
    await expect(page.locator('.cm-content')).toContainText("@supports not (d: path('M 0 0'))")
    await expect(page.locator('.cm-content')).toContainText('id="p__fb1"')
  })

  test('o tamanho do arquivo aparece e cresce com o flipbook', async ({ page }) => {
    await loadBars(page)
    const bytes = async () => {
      const t = (await page.getByTestId('size').innerText()).trim()
      const [n, unit] = t.split(' ')
      return Number(n) * (unit === 'KB' ? 1024 : 1)
    }
    const native = await bytes()
    expect(native).toBeGreaterThan(100)
    await page.getByTestId('path-mode').selectOption('flipbook')
    await expect.poll(bytes).toBeGreaterThan(native * 2)
  })

  test('mudar o modo desfaz com um clique', async ({ page }) => {
    await loadBars(page)
    await page.getByTestId('path-mode').selectOption('flipbook')
    await expect(page.locator('.cm-content')).toContainText('__fb')
    await page.getByTestId('undo').click()
    await expect(page.getByTestId('path-mode')).toHaveValue('native')
    await expect(page.locator('.cm-content')).not.toContainText('__fb')
  })
})

test.describe('estruturas diferentes', () => {
  const load = async (page: Page) => {
    await page.goto('/')
    await send(page, [tri(), curvy()])
    await expect(page.getByTestId('frame-item')).toHaveCount(2)
  }

  test('o app interpola e avisa; o número de passos é o do campo', async ({ page }) => {
    await load(page)
    await expect(page.getByTestId('warning').filter({ hasText: 'interpolado' })).toBeVisible()
    await page.getByTestId('morph-steps').fill('4')
    await page.getByTestId('duration').fill('1')
    await expect.poll(async () => ((await editorText(page)).match(/animation-timing-function: linear;/g) ?? []).length).toBe(3)
  })

  test('sem interpolar, avisa que a forma troca de uma vez, e não há passos', async ({ page }) => {
    await load(page)
    await page.getByTestId('morph').uncheck()
    await expect(page.getByTestId('warning').filter({ hasText: 'não pôde ser interpolado' })).toBeVisible()
    await expect(page.locator('.cm-content')).not.toContainText('animation-timing-function: linear;')
  })

  test('o campo de passos limita a 100', async ({ page }) => {
    await load(page)
    await page.getByTestId('morph-steps').fill('500')
    await page.getByTestId('morph-steps').blur()
    await expect(page.getByTestId('morph-steps')).toHaveValue('100')
  })
})

test.describe('saída', () => {
  test('movimento reduzido: o @media sai por padrão e dá para desligar', async ({ page }) => {
    await loadBars(page)
    await expect(page.locator('.cm-content')).toContainText('prefers-reduced-motion')
    await page.getByTestId('reduced-motion-option').uncheck()
    await expect(page.locator('.cm-content')).not.toContainText('prefers-reduced-motion')
    await page.getByTestId('reduced-motion-option').check()
    await expect(page.locator('.cm-content')).toContainText('prefers-reduced-motion')
  })

  test('compacto: o CSS vira uma linha, menor, e a animação continua igual', async ({ page }) => {
    await loadBars(page)
    const before = Number((await page.getByTestId('size').innerText()).split(' ')[0])
    const lines = () => page.locator('.cm-line').count()
    const normalLines = await lines()
    await page.getByTestId('compact').check()
    await expect.poll(lines).toBeLessThan(normalLines - 10)
    const after = Number((await page.getByTestId('size').innerText()).split(' ')[0])
    expect(after).toBeLessThan(before)
    await expect(page.getByTestId('scene')).toBeVisible()
    await expect.poll(async () => (await page.evaluate(() => (document.querySelector('[data-testid=scene]') as HTMLIFrameElement).contentDocument!.getAnimations().length))).toBeGreaterThan(0)
  })
})

test.describe('projeto', () => {
  test('modo, passos e saída ficam salvos e voltam ao reabrir', async ({ page }) => {
    await loadBars(page)
    await page.getByTestId('path-mode').selectOption('fallback')
    await page.getByTestId('morph-steps').fill('6')
    await page.getByTestId('compact').check()
    await page.getByTestId('reduced-motion-option').uncheck()
    const before = await editorText(page)
    await expect(page.getByTestId('save-status')).toHaveText('Salvo neste navegador')

    await page.reload()
    await expect(page.getByTestId('frame-item')).toHaveCount(2)
    await expect(page.getByTestId('path-mode')).toHaveValue('fallback')
    await expect(page.getByTestId('morph-steps')).toHaveValue('6')
    await expect(page.getByTestId('compact')).toBeChecked()
    await expect(page.getByTestId('reduced-motion-option')).not.toBeChecked()
    expect(await editorText(page)).toBe(before)
  })
})
