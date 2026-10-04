import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { animations, centerX, editorText, fixture, inline, loadMove, names, progress, send } from './helpers.ts'

const morph = async (page: Page) => {
  await page.goto('/')
  await send(page, [await fixture(page, 'morph-1'), await fixture(page, 'morph-2'), await fixture(page, 'morph-3')])
  await expect(page.getByTestId('frame-item')).toHaveCount(3)
}

/** Escolhe um quadro na faixa de miniaturas (só seleciona, sem mexer na cena). */
const pick = (page: Page, i: number) => page.getByTestId('frame-item').nth(i).click()
const box = async (page: Page, testId: string, i = 0) => (await page.getByTestId(testId).nth(i).boundingBox())!

async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, to.y, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
}

test.describe('tempo', () => {
  test('o peso de um trecho muda a largura do bloco e os percentuais do CSS', async ({ page }) => {
    await morph(page)
    await pick(page, 0)
    await page.getByTestId('weight').fill('3')
    await expect(page.locator('.cm-content')).toContainText('75% {')
    const track = await box(page, 'timeline-track')
    const first = await box(page, 'timeline-block', 0)
    expect(first.width / track.width).toBeCloseTo(0.75, 1)
    await expect(page.getByTestId('seconds')).toHaveText('0.75 s')
  })

  test('arrastar a borda de um bloco muda o peso, e é um passo só para desfazer', async ({ page }) => {
    await morph(page)
    const track = await box(page, 'timeline-track')
    const handle = await box(page, 'timeline-handle', 0)
    await drag(page, { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }, { x: track.x + track.width * 0.75, y: handle.y + handle.height / 2 })

    // O mouse não acerta 75% exato: o meio do CSS fica perto disso (74,9%, por exemplo).
    await expect.poll(async () => Number(/\n\s*([\d.]+)% \{[^}]*\}\s*\n\s*100%/.exec(await editorText(page))?.[1])).toBeGreaterThan(72)
    const middle = Number(/\n\s*([\d.]+)% \{[^}]*\}\s*\n\s*100%/.exec(await editorText(page))![1])
    expect(middle).toBeLessThan(78)
    const first = await box(page, 'timeline-block', 0)
    expect(first.width / track.width).toBeCloseTo(0.75, 1)

    await page.getByTestId('undo').click()
    await expect(page.locator('.cm-content')).toContainText('50% {')
    await expect(page.locator('.cm-content')).not.toContainText('75% {')
  })

  test('as setas ajustam a borda com o teclado', async ({ page }) => {
    await morph(page)
    const handle = page.getByTestId('timeline-handle').first()
    await handle.focus()
    await handle.press('ArrowRight')
    await handle.press('ArrowRight')
    await expect(handle).toHaveAttribute('aria-valuenow', '1.2')
    await page.getByTestId('timeline-handle').first().press('ArrowLeft')
    await expect(handle).toHaveAttribute('aria-valuenow', '1.1')
  })

  test('a espera do fim aparece como bloco, repete o último quadro e encolhe arrastando', async ({ page }) => {
    await morph(page)
    await expect(page.getByTestId('timeline-hold')).toHaveCount(0)
    await page.getByTestId('hold').fill('2')
    await expect(page.getByTestId('timeline-hold')).toBeVisible()
    // Dois trechos de 1 e espera de 2: quadros em 0, 25 e 50%; o último repete a 100%.
    await expect(page.locator('.cm-content')).toContainText('25% {')
    await expect(page.locator('.cm-content')).toContainText('100% {')

    const track = await box(page, 'timeline-track')
    const handle = await box(page, 'timeline-hold-handle')
    await drag(page, { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }, { x: track.x + track.width * 0.62, y: handle.y + handle.height / 2 })
    const hold = await box(page, 'timeline-hold')
    // A borda foi até 62% do tempo e a espera começa em 50%: sobram uns 12% (antes eram 50%).
    expect(hold.width / track.width).toBeGreaterThan(0.08)
    expect(hold.width / track.width).toBeLessThan(0.2)
  })

  test('ping-pong, fill-mode e repetições entram no CSS', async ({ page }) => {
    await morph(page)
    await page.getByTestId('pingpong').check()
    await expect(page.getByTestId('direction')).toHaveValue('alternate')
    await page.getByTestId('fill').selectOption('both')
    await expect(page.locator('.cm-content')).toContainText('infinite alternate both;')
    await page.getByTestId('pingpong').uncheck()
    await expect(page.getByTestId('direction')).toHaveValue('normal')
  })
})

test.describe('easing', () => {
  test('um nome de easing vai como animation-timing-function no trecho', async ({ page }) => {
    await morph(page)
    await pick(page, 0)
    await page.getByTestId('easing-select').selectOption('ease-out')
    await expect(page.locator('.cm-content')).toContainText('animation-timing-function: ease-out;')
    await page.getByTestId('easing-select').selectOption('')
    await expect(page.locator('.cm-content')).not.toContainText('animation-timing-function')
  })

  test('curva personalizada: números e o arrastar dos pontos geram o cubic-bezier', async ({ page }) => {
    await morph(page)
    await pick(page, 0)
    await page.getByTestId('easing-select').selectOption('custom')
    await page.getByTestId('easing-x1').fill('0.3')
    await expect(page.locator('.cm-content')).toContainText('cubic-bezier(0.3,')

    const handle = await box(page, 'curve-handle-1')
    const curve = await box(page, 'curve')
    // O ponto vai para o canto de cima, à direita da caixa do desenho.
    await drag(page, { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 }, { x: curve.x + curve.width * 0.7, y: curve.y + curve.height * 0.2 })
    // O último movimento do arrasto ainda pode estar sendo processado: os números e o CSS têm que concordar no fim.
    await expect
      .poll(async () => {
        const x1 = await page.getByTestId('easing-x1').inputValue()
        const y1 = await page.getByTestId('easing-y1').inputValue()
        return (await editorText(page)).includes(`cubic-bezier(${x1}, ${y1},`)
      })
      .toBe(true)
    expect(Number(await page.getByTestId('easing-x1').inputValue())).toBeGreaterThan(0.5)
    expect(Number(await page.getByTestId('easing-y1').inputValue())).toBeGreaterThan(1)
  })

  test('cada trecho tem o seu easing', async ({ page }) => {
    await morph(page)
    await pick(page, 0)
    await page.getByTestId('easing-select').selectOption('ease-in')
    await pick(page, 1)
    await page.getByTestId('easing-select').selectOption('linear')
    const text = await editorText(page)
    expect(text).toMatch(/0%\s*\{[^}]*animation-timing-function: ease-in;/)
    expect(text).toMatch(/50%\s*\{[^}]*animation-timing-function: linear;/)
  })

  test('o último quadro não começa trecho, então não tem easing para escolher', async ({ page }) => {
    await morph(page)
    await pick(page, 2)
    await expect(page.getByTestId('weight')).toHaveCount(0)
    await expect(page.getByTestId('frame-panel')).toContainText('último quadro')
  })
})

test.describe('cabeça de reprodução', () => {
  test('clicar na linha do tempo pausa e leva a animação até aquele ponto', async ({ page }) => {
    await loadMove(page)
    const track = await box(page, 'timeline-track')
    await page.mouse.click(track.x + track.width * 0.5, track.y + track.height - 6)
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(async () => (await animations(page)).map((a) => a.state)).toEqual(['paused'])
    await expect.poll(() => progress(page)).toBeCloseTo(0.5, 1)
    // A 50% está o quadro 2: a bola em cx = 50.
    expect(await centerX(page, 'ball')).toBeCloseTo(50, 0)
  })

  test('arrastar pela linha do tempo acompanha o ponteiro', async ({ page }) => {
    await loadMove(page)
    const track = await box(page, 'timeline-track')
    const y = track.y + track.height - 6
    await drag(page, { x: track.x + track.width * 0.1, y }, { x: track.x + track.width * 0.9, y })
    await expect.poll(() => progress(page)).toBeGreaterThan(0.85)
    expect(await centerX(page, 'ball')).toBeGreaterThan(80)
  })

  test('os botões andam de quadro-chave em quadro-chave e vão às pontas', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('step-first').click()
    await expect.poll(async () => centerX(page, 'ball')).toBeCloseTo(10, 0)
    await page.getByTestId('step-next').click()
    await expect.poll(async () => centerX(page, 'ball')).toBeCloseTo(50, 0)
    await page.getByTestId('step-next').click()
    await expect.poll(async () => centerX(page, 'ball')).toBeGreaterThan(89)
    await page.getByTestId('step-prev').click()
    await expect.poll(async () => centerX(page, 'ball')).toBeCloseTo(50, 0)
    await page.getByTestId('step-last').click()
    await expect.poll(async () => centerX(page, 'ball')).toBeGreaterThan(89)
  })

  test('clicar no marcador de um quadro escolhe o quadro e vai até ele', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('timeline-marker').nth(1).click()
    await expect(page.getByTestId('frame-item').nth(1)).toHaveClass(/selected/)
    await expect.poll(() => progress(page)).toBeCloseTo(0.5, 1)
    expect(await centerX(page, 'ball')).toBeCloseTo(50, 0)
  })

  test('tocando, a cabeça anda sozinha; pausada, fica onde está', async ({ page }) => {
    await loadMove(page)
    const a = await progress(page)
    await page.waitForTimeout(350)
    const b = await progress(page)
    expect(b).not.toBe(a)

    await page.getByTestId('transport-play').click()
    await expect.poll(async () => (await animations(page)).map((x) => x.state)).toEqual(['paused'])
    // O atributo é atualizado a cada quadro de tela e pode estar um quadro atrás da pausa.
    await page.waitForTimeout(150)
    const c = await progress(page)
    await page.waitForTimeout(350)
    expect(await progress(page)).toBe(c)
  })

  test('mudar o tempo com a animação pausada não perde o ponto em que estava', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('timeline-marker').nth(1).click()
    await expect.poll(async () => centerX(page, 'ball')).toBeCloseTo(50, 0)
    await pick(page, 0)
    await page.getByTestId('weight').fill('3')
    // O quadro 2 agora cai a 75%; a prévia recarrega e volta ao ponto de 50% do percurso.
    await expect(page.locator('.cm-content')).toContainText('75% {')
    await expect.poll(() => progress(page)).toBeCloseTo(0.5, 1)
  })
})

test.describe('cascas de cebola', () => {
  test('com a animação pausada, mostra o quadro anterior e o seguinte do escolhido', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('timeline-marker').nth(1).click() // escolhe o 2 e pausa
    await page.getByTestId('onion-toggle').click()
    await expect(page.getByTestId('onion-prev')).toBeVisible()
    await expect(page.getByTestId('onion-next')).toBeVisible()

    // Tocando, elas somem.
    await page.getByTestId('play-toggle').click()
    await expect(page.getByTestId('onion-prev')).toHaveCount(0)
  })

  test('no primeiro quadro só há o seguinte, e no último só o anterior', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('onion-toggle').click()
    await page.getByTestId('timeline-marker').nth(0).click()
    await expect(page.getByTestId('onion-prev')).toHaveCount(0)
    await expect(page.getByTestId('onion-next')).toBeVisible()
    await page.getByTestId('timeline-marker').nth(2).click()
    await expect(page.getByTestId('onion-prev')).toBeVisible()
    await expect(page.getByTestId('onion-next')).toHaveCount(0)
  })
})

test.describe('cascas de cebola: visibilidade', () => {
  /** Conta os pixels avermelhados e azulados de uma captura, decodificada dentro do navegador. */
  const tintedPixels = (page: Page, png: Buffer) =>
    page.evaluate(async (b64) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const { data } = ctx.getImageData(0, 0, img.width, img.height)
      let red = 0
      let blue = 0
      for (let i = 0; i < data.length; i += 4) {
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
        if (r > 110 && g < r * 0.5 && b < r * 0.5) red++
        if (b > 110 && b > r * 1.6 && b > g * 1.2) blue++
      }
      return { red, blue }
    }, png.toString('base64'))

  test('o anterior aparece em vermelho e o seguinte em azul, com cor de verdade, não esmaecida', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('timeline-marker').nth(1).click() // quadro 2: a bola verde, no meio
    await page.getByTestId('onion-toggle').click()
    await expect(page.getByTestId('onion-prev')).toBeVisible()
    await page.waitForTimeout(300)

    const shot = await page.locator('.stage').screenshot()
    const { red, blue } = await tintedPixels(page, shot)
    // Uma bola de raio 8 numa cena de 400 px de altura ocupa uns 3000 px: pede-se bem menos que isso, mas bem mais que ruído.
    expect(red, 'pixels avermelhados (quadro anterior)').toBeGreaterThan(800)
    expect(blue, 'pixels azulados (quadro seguinte)').toBeGreaterThan(800)
  })

  test('a intensidade é ajustável', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('timeline-marker').nth(1).click()
    await page.getByTestId('onion-toggle').click()
    await page.getByTestId('onion-opacity').fill('90')
    await expect(page.getByTestId('onion-prev')).toHaveCSS('opacity', '0.9')
    await page.getByTestId('onion-opacity').fill('20')
    await expect(page.getByTestId('onion-next')).toHaveCSS('opacity', '0.2')
  })
})

test.describe('faixas', () => {
  test('desligar uma propriedade a tira do CSS; religar a devolve; desfazer também', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('tracks').locator('summary').click()
    await expect(page.getByTestId('track-toggle')).toHaveCount(2)
    await expect(page.locator('.cm-content')).toContainText('fill: #ff0000;')

    await page.locator('[data-testid=track-toggle][data-key="ball|fill"]').uncheck()
    await expect(page.locator('.cm-content')).not.toContainText('fill: #ff0000;')
    await expect(page.locator('.cm-content')).toContainText('cx: 10px;')

    await page.getByTestId('undo').click()
    await expect(page.locator('.cm-content')).toContainText('fill: #ff0000;')
    await page.getByTestId('redo').click()
    await expect(page.locator('.cm-content')).not.toContainText('fill: #ff0000;')

    await page.locator('[data-testid=track-toggle][data-key="ball|fill"]').check()
    await expect(page.locator('.cm-content')).toContainText('fill: #ff0000;')
  })

  test('o interruptor do elemento liga e desliga todas as propriedades dele', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('tracks').locator('summary').click()
    await page.getByTestId('track-toggle-all').uncheck()
    await expect(page.locator('.cm-content')).not.toContainText('@keyframes')
    await expect(page.getByTestId('tracks')).toContainText('0 de 2 ligadas')
    await page.getByTestId('track-toggle-all').check()
    await expect(page.locator('.cm-content')).toContainText('@keyframes')
  })
})

test.describe('casar elementos sem id pela posição', () => {
  const frames = () => [
    inline('a.svg', '<circle cx="10" cy="50" r="5"/>'),
    inline('b.svg', '<circle cx="90" cy="50" r="5"/>'),
  ]

  test('desligado, não anima e avisa; ligado, anima e diz o que fez', async ({ page }) => {
    await page.goto('/')
    await send(page, frames())
    await expect(page.getByTestId('warning').filter({ hasText: 'não será animado' }).first()).toBeVisible()
    await expect(page.locator('.cm-content')).not.toContainText('@keyframes')

    await page.getByTestId('match-position').check()
    await expect(page.locator('.cm-content')).toContainText('@keyframes')
    await expect(page.locator('.cm-content')).toContainText('id="pos-0"')
    await expect(page.getByTestId('warning').filter({ hasText: 'casado' })).toBeVisible()
    await expect(page.getByTestId('warning').filter({ hasText: 'não será animado' })).toHaveCount(0)

    // E anima de verdade, em posição.
    await page.getByTestId('step-first').click()
    await expect.poll(async () => centerX(page, 'pos-0')).toBeCloseTo(10, 0)
    await page.getByTestId('step-last').click()
    await expect.poll(async () => centerX(page, 'pos-0')).toBeGreaterThan(89)
  })
})

test.describe('desfazer cobre tempo, easing e ordem', () => {
  test('peso, easing e reordenação voltam um a um', async ({ page }) => {
    await morph(page)
    await pick(page, 0)
    await page.getByTestId('weight').fill('3')
    await page.getByTestId('easing-select').selectOption('ease-out')
    await page.getByTestId('frame-item').nth(0).getByTestId('frame-right').click()
    expect(await names(page)).toEqual(['morph-2.svg', 'morph-1.svg', 'morph-3.svg'])

    await page.getByTestId('undo').click()
    expect(await names(page)).toEqual(['morph-1.svg', 'morph-2.svg', 'morph-3.svg'])
    await page.getByTestId('undo').click()
    await expect(page.locator('.cm-content')).not.toContainText('animation-timing-function')
    await expect(page.locator('.cm-content')).toContainText('75% {')
    await page.getByTestId('undo').click()
    await expect(page.locator('.cm-content')).not.toContainText('75% {')
  })
})

test.describe('projeto salvo', () => {
  test('fecha e volta: quadros, ordem, tempos, easing, ajustes e nome continuam', async ({ page }) => {
    await morph(page)
    await page.getByTestId('project-name').fill('Triângulo')
    await pick(page, 0)
    await page.getByTestId('weight').fill('3')
    await page.getByTestId('easing-select').selectOption('ease-out')
    await page.getByTestId('duration').fill('2.5')
    await page.getByTestId('hold').fill('1')
    await page.getByTestId('frame-item').nth(2).getByTestId('frame-left').click()
    const before = await editorText(page)
    await expect(page.getByTestId('save-status')).toHaveText('Salvo neste navegador')

    await page.reload()
    await expect(page.getByTestId('frame-item')).toHaveCount(3)
    expect(await names(page)).toEqual(['morph-1.svg', 'morph-3.svg', 'morph-2.svg'])
    await expect(page.getByTestId('project-name')).toHaveValue('Triângulo')
    await expect(page.getByTestId('duration')).toHaveValue('2.5')
    await expect(page.getByTestId('hold')).toHaveValue('1')
    await expect(page.getByTestId('timeline')).toBeVisible()
    await expect(page.locator('.cm-content')).toContainText('animation-timing-function: ease-out;')
    expect(await editorText(page)).toBe(before)
  })

  test('sem nada enviado não cria registro', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(1200)
    await page.getByTestId('projects-open').click()
    await expect(page.getByTestId('projects-dialog')).toContainText('Nenhum projeto salvo')
  })

  test('a janela de projetos lista, abre, cria e exclui', async ({ page }) => {
    await morph(page)
    await page.getByTestId('project-name').fill('Primeiro')
    await expect(page.getByTestId('save-status')).toHaveText('Salvo neste navegador')

    await page.getByTestId('projects-open').click()
    await expect(page.getByTestId('project-item')).toHaveCount(1)
    await expect(page.getByTestId('project-item-name')).toHaveText('Primeiro')

    await page.getByTestId('project-new').click()
    await expect(page.getByTestId('frame-item')).toHaveCount(0)
    await expect(page.getByTestId('project-name')).toHaveValue('Sem título')

    await send(page, [await fixture(page, 'move-1'), await fixture(page, 'move-2')])
    await page.getByTestId('project-name').fill('Segundo')
    await expect(page.getByTestId('save-status')).toHaveText('Salvo neste navegador')

    await page.getByTestId('projects-open').click()
    await expect(page.getByTestId('project-item')).toHaveCount(2)
    await page.getByTestId('project-item').filter({ hasText: 'Primeiro' }).getByTestId('project-open').click()
    await expect(page.getByTestId('project-name')).toHaveValue('Primeiro')
    expect(await names(page)).toEqual(['morph-1.svg', 'morph-2.svg', 'morph-3.svg'])

    // Excluir o que está aberto esvazia a área de trabalho.
    await page.getByTestId('projects-open').click()
    await page.getByTestId('project-item').filter({ hasText: 'Primeiro' }).getByTestId('project-delete').click()
    await expect(page.getByTestId('project-item')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('frame-item')).toHaveCount(0)
  })

  test('sem IndexedDB o app segue funcionando e diz que não vai salvar', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true }))
    await morph(page)
    await expect(page.getByTestId('save-status')).toContainText('Sem salvamento automático')
    await expect(page.getByTestId('scene')).toBeVisible()
    expect((await editorText(page)).length).toBeGreaterThan(50)
  })
})

test.describe('arquivo do projeto', () => {
  test('exportar e abrir em outro navegador limpo reproduz o mesmo projeto', async ({ page, browser }) => {
    await morph(page)
    await page.getByTestId('project-name').fill('Ida e volta')
    await pick(page, 1)
    await page.getByTestId('weight').fill('2')
    await page.getByTestId('easing-select').selectOption('ease-in-out')
    await page.getByTestId('fill').selectOption('forwards')
    const original = await editorText(page)

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('project-export').click()])
    expect(download.suggestedFilename()).toBe('ida-e-volta.svganim.json')
    const path = await download.path()
    const file = JSON.parse(readFileSync(path, 'utf8'))
    expect(file).toMatchObject({ format: 'svganim', version: 1, name: 'Ida e volta' })
    expect(file.frames).toHaveLength(3)

    const other = await (await browser.newContext()).newPage()
    await other.goto('/')
    await other.getByTestId('project-import').setInputFiles(path)
    await expect(other.getByTestId('frame-item')).toHaveCount(3)
    await expect(other.getByTestId('project-name')).toHaveValue('Ida e volta')
    await expect(other.getByTestId('fill')).toHaveValue('forwards')
    expect(await editorText(other)).toBe(original)
    await other.context().close()
  })

  test('arquivo que não é do app vira erro, e arquivo com SVG hostil sai limpo e sem executar nada', async ({ page }) => {
    const dialogs: string[] = []
    page.on('dialog', (d) => (dialogs.push(d.message()), d.dismiss()))
    await page.goto('/')

    await page.getByTestId('project-import').setInputFiles({ name: 'lixo.json', mimeType: 'application/json', buffer: Buffer.from('{"oi":1}') })
    await expect(page.getByTestId('error')).toContainText('não é um projeto do svgAnimator')

    const hostile = {
      format: 'svganim',
      version: 1,
      name: 'x',
      settings: { duration: -1, direction: 'sideways' },
      frames: [
        { name: 'h1.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)"><script>alert(2)</script><rect id="r" x="0" width="5" height="5" onclick="alert(3)"/></svg>', weight: 1, easing: 'ease; } body { display:none' },
        { name: 'h2.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect id="r" x="5" width="5" height="5"/></svg>', weight: 1 },
      ],
    }
    await page.getByTestId('project-import').setInputFiles({ name: 'h.svganim.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(hostile)) })
    await expect(page.getByTestId('frame-item')).toHaveCount(2)
    await expect(page.getByTestId('warning').filter({ hasText: 'removido por segurança' })).toBeVisible()
    await page.waitForTimeout(400)
    expect(dialogs).toEqual([])
    const text = await editorText(page)
    expect(text).not.toMatch(/alert|onclick|onload|display:none|<script/)
    await expect(page.getByTestId('duration')).toHaveValue('0.1') // -1 no arquivo foi limitado ao mínimo do campo
  })

  test('um arquivo com quadro quebrado abre os outros e avisa do que pulou', async ({ page }) => {
    await page.goto('/')
    const file = {
      format: 'svganim',
      version: 1,
      name: 'meio quebrado',
      frames: [
        { name: 'bom.svg', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect id="r"/></svg>' },
        { name: 'ruim.svg', svg: '<svg' },
      ],
    }
    await page.getByTestId('project-import').setInputFiles({ name: 'q.svganim.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) })
    await expect(page.getByTestId('frame-item')).toHaveCount(1)
    await expect(page.getByTestId('error')).toContainText('ruim.svg')
  })
})
