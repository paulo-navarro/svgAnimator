import { expect, test } from '@playwright/test'

import { animations, editorText, fixture, loadMove, names, send, type Upload } from './helpers.ts'

test.describe('fluxo principal', () => {
  test('quadros entram na ordem escolhida, mesmo que o primeiro seja o mais lento de ler (bug 1)', async ({ page }) => {
    await page.goto('/')
    await send(page, [await fixture(page, 'move-1', 3_000_000), await fixture(page, 'move-2'), await fixture(page, 'move-3')])
    await expect(page.getByTestId('frame-item')).toHaveCount(3)
    expect(await names(page)).toEqual(['move-1.svg', 'move-2.svg', 'move-3.svg'])
  })

  test('a cena toca, pausa e volta a tocar; o botão e o espaço fazem o mesmo', async ({ page }) => {
    await loadMove(page)
    await expect.poll(async () => (await animations(page)).map((a) => a.state)).toEqual(['running'])

    const toggle = page.getByTestId('play-toggle')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(async () => (await animations(page)).map((a) => a.state)).toEqual(['paused'])

    await page.locator('body').press('Space')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await expect.poll(async () => (await animations(page)).map((a) => a.state)).toEqual(['running'])
  })

  test('o editor mostra o SVG gerado, e o SVG baixado é o mesmo texto e anima sozinho', async ({ page, browser, browserName }) => {
    await loadMove(page)
    const shown = await editorText(page)
    expect(shown).toContain('@keyframes')
    expect(shown).not.toMatch(/<script/i)

    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()])
    expect(download.suggestedFilename()).toBe('animacao.svg')
    const path = await download.path()
    const body = (await import('node:fs')).readFileSync(path, 'utf8')
    expect(body.startsWith('<svg')).toBe(true)
    expect(body).toContain('<style>')
    expect(body).not.toMatch(/<script/i)
    // O editor quebra linhas visualmente, mas o texto de dentro é o mesmo.
    expect(body.replace(/\s+/g, ' ')).toContain(shown.replace(/\s+/g, ' ').slice(0, 200))

    // Aberto sozinho, num documento à parte, o SVG baixado anima.
    const other = await (await browser.newContext({ reducedMotion: 'no-preference' })).newPage()
    await other.route('http://svg.test/animacao.svg', (r) => r.fulfill({ contentType: 'image/svg+xml', body }))
    await other.goto('http://svg.test/animacao.svg')
    expect(await other.evaluate(() => document.getAnimations().length)).toBeGreaterThan(0)

    // E dentro de um <img>, onde não roda script nenhum, também: duas capturas no tempo diferem.
    // Menos no WebKit em Linux: numa imagem ele lê a preferência do próprio sistema (ligada no container), não a que
    // o Playwright emula, e o @media do arquivo desliga a animação, que é o que ele deve fazer. O `<img>` no WebKit é
    // coberto em `paths.spec.ts`, com o SVG gerado sem essa regra.
    test.skip(browserName === 'webkit', 'WebKit em Linux lê o reduced-motion do sistema dentro de <img>')
    await other.route('http://svg.test/page.html', (r) =>
      r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#000"><img src="/animacao.svg" width="300" height="300"></body>' }),
    )
    await other.goto('http://svg.test/page.html')
    await other.waitForLoadState('load')
    const first = await other.screenshot({ clip: { x: 0, y: 0, width: 300, height: 300 } })
    await other.waitForTimeout(450)
    const second = await other.screenshot({ clip: { x: 0, y: 0, width: 300, height: 300 } })
    expect(first.equals(second)).toBe(false)
    await other.context().close()
  })

  test('copiar CSS avisa que copiou', async ({ page, context, browserName }) => {
    if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await loadMove(page)
    await page.getByTestId('copy-css').click()
    await expect(page.getByTestId('toast')).toHaveText('CSS copiado')
    // `navigator.clipboard` só existe em contexto seguro (localhost ou https); o serviço do compose não é.
    // Quando existe, confere o conteúdo; quando não, o método antigo do app já deu o aviso acima.
    if (browserName === 'chromium' && (await page.evaluate(() => isSecureContext))) {
      expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('@keyframes')
    }
  })
})

test.describe('quadros', () => {
  test('reordenar pelos botões e por arrastar; a cena e o editor acompanham', async ({ page }) => {
    await loadMove(page)
    const first = await editorText(page)

    await page.getByTestId('frame-item').nth(0).getByTestId('frame-right').click()
    expect(await names(page)).toEqual(['move-2.svg', 'move-1.svg', 'move-3.svg'])
    expect(await editorText(page)).not.toBe(first)

    await page.getByTestId('frame-item').nth(2).dragTo(page.getByTestId('frame-item').nth(0))
    expect(await names(page)).toEqual(['move-3.svg', 'move-2.svg', 'move-1.svg'])
  })

  test('remover, desfazer e refazer (botões e Ctrl+Z)', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('frame-item').nth(1).getByTestId('frame-remove').click()
    expect(await names(page)).toEqual(['move-1.svg', 'move-3.svg'])

    await page.getByTestId('undo').click()
    expect(await names(page)).toEqual(['move-1.svg', 'move-2.svg', 'move-3.svg'])
    await page.getByTestId('redo').click()
    expect(await names(page)).toEqual(['move-1.svg', 'move-3.svg'])

    await page.locator('body').press('ControlOrMeta+z')
    expect(await names(page)).toEqual(['move-1.svg', 'move-2.svg', 'move-3.svg'])
    await page.locator('body').press('ControlOrMeta+Shift+z')
    expect(await names(page)).toEqual(['move-1.svg', 'move-3.svg'])
  })

  test('setas escolhem o quadro', async ({ page }) => {
    await loadMove(page)
    const items = page.getByTestId('frame-item')
    await expect(items.nth(2)).toHaveClass(/selected/) // o último enviado começa escolhido
    await page.locator('body').press('ArrowLeft')
    await expect(items.nth(1)).toHaveClass(/selected/)
    await page.locator('body').press('ArrowLeft')
    await page.locator('body').press('ArrowLeft')
    await expect(items.nth(0)).toHaveClass(/selected/)
    await page.locator('body').press('ArrowRight')
    await expect(items.nth(1)).toHaveClass(/selected/)
  })

  test('arrastar arquivos para a página também envia', async ({ page }) => {
    await page.goto('/')
    const a = await fixture(page, 'move-1')
    const b = await fixture(page, 'move-2')
    await page.evaluate(
      ([x, y]) => {
        const dt = new DataTransfer()
        for (const f of [x, y]) dt.items.add(new File([f.text], f.name, { type: 'image/svg+xml' }))
        const target = document.querySelector('.app')!
        for (const type of ['dragenter', 'dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: dt }))
      },
      [
        { name: a.name, text: a.buffer.toString() },
        { name: b.name, text: b.buffer.toString() },
      ],
    )
    await expect(page.getByTestId('frame-item')).toHaveCount(2)
    expect(await names(page)).toEqual(['move-1.svg', 'move-2.svg'])
  })
})

test.describe('avisos e erros', () => {
  test('um arquivo ruim não derruba os outros', async ({ page }) => {
    await page.goto('/')
    const bad: Upload = { name: 'quebrado.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><g></svg>') }
    await send(page, [await fixture(page, 'move-1'), bad, await fixture(page, 'move-2')])
    await expect(page.getByTestId('frame-item')).toHaveCount(2)
    await expect(page.getByTestId('error')).toContainText('quebrado.svg: XML inválido')

    await page.getByTestId('error').getByRole('button', { name: 'Dispensar' }).click()
    await expect(page.getByTestId('error')).toHaveCount(0)
  })

  test('SVG hostil: nada executa, e o que foi removido aparece como aviso', async ({ page }) => {
    const dialogs: string[] = []
    page.on('dialog', (d) => (dialogs.push(d.message()), d.dismiss()))
    await page.goto('/')
    await send(page, [await fixture(page, 'hostile-1'), await fixture(page, 'hostile-2')])
    await expect(page.getByTestId('frame-item')).toHaveCount(2)
    await expect(page.getByTestId('warning').filter({ hasText: 'hostile-1.svg: removido por segurança' })).toBeVisible()
    await expect(page.getByTestId('warning').filter({ hasText: 'hostile-1.svg: <style> ignorado' })).toBeVisible()
    await page.waitForTimeout(500)
    expect(dialogs).toEqual([])
    expect(await editorText(page)).not.toMatch(/alert|onclick|evil\.test/)
  })

  test('clicar num aviso de quadro leva ao quadro', async ({ page }) => {
    await loadMove(page)
    const warning = page.getByTestId('warning').filter({ hasText: 'quadro 1: 1 elemento sem id' })
    await expect(warning).toBeVisible()
    await page.getByTestId('frame-item').nth(2).click()
    await warning.getByRole('button').first().click()
    await expect(page.getByTestId('frame-item').nth(0)).toHaveClass(/selected/)
  })

  test('clicar num aviso de elemento seleciona o id no editor', async ({ page }) => {
    await page.goto('/')
    // "shape" existe nos quadros 1 e 2 e não no 3.
    await send(page, [await fixture(page, 'morph-1'), await fixture(page, 'morph-2'), await fixture(page, 'hostile-2')])
    await expect(page.getByTestId('frame-item')).toHaveCount(3)
    const warning = page.getByTestId('warning').filter({ hasText: '"shape" não existe no quadro 3' })
    await warning.getByRole('button').first().click()
    await expect.poll(() => page.evaluate(() => getSelection()?.toString())).toBe('id="shape"')
  })

  test('arquivo grande demais é recusado sem travar, e os outros entram', async ({ page }) => {
    await page.goto('/')
    const huge: Upload = { name: 'enorme.svg', mimeType: 'image/svg+xml', buffer: Buffer.alloc(11 * 1024 * 1024, 'x') }
    await send(page, [huge, await fixture(page, 'move-1')])
    await expect(page.getByTestId('frame-item')).toHaveCount(1)
    await expect(page.getByTestId('error')).toContainText('enorme.svg: grande demais')
  })
})

test.describe('ajustes e editor', () => {
  test('os ajustes entram no CSS e valem para a prévia', async ({ page }) => {
    await loadMove(page)
    await page.getByTestId('duration').fill('2.5')
    await page.getByTestId('delay').fill('0.5')
    await page.getByTestId('direction').selectOption('alternate')
    await page.getByTestId('infinite').uncheck()
    await page.getByTestId('iterations').fill('3')
    await expect(page.locator('.cm-content')).toContainText(/2\.5s ease 0\.5s 3 alternate/)

    await expect.poll(async () => page.evaluate(() => {
      const doc = (document.querySelector('[data-testid=scene]') as HTMLIFrameElement).contentDocument!
      const t = doc.getAnimations()[0]?.effect?.getComputedTiming()
      return t ? [t.duration, t.iterations, t.direction] : null
    })).toEqual([2500, 3, 'alternate'])
  })

  test('desfazer volta ajustes, e digitar num campo é um passo só', async ({ page }) => {
    await loadMove(page)
    const before = await page.getByTestId('undo').isEnabled()
    await page.getByTestId('duration').fill('')
    await page.getByTestId('duration').pressSequentially('3')
    await expect(page.locator('.cm-content')).toContainText('3s ease')
    await page.getByTestId('undo').click()
    await expect(page.locator('.cm-content')).toContainText('1s ease')
    expect(before).toBe(true) // o envio dos quadros também é um passo
  })

  test('editar o texto atualiza a prévia; texto inválido avisa; restaurar volta ao gerado', async ({ page }) => {
    await loadMove(page)
    const generated = await editorText(page)

    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle id="mine" cx="5" cy="5" r="3"/></svg>'
    await page.locator('.cm-content').fill(svg)
    await expect(page.getByTestId('edited')).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => (document.querySelector('[data-testid=scene]') as HTMLIFrameElement | null)?.contentDocument?.getElementById('mine') != null))
      .toBe(true)

    await page.locator('.cm-content').fill('<svg')
    await expect(page.getByTestId('invalid')).toBeVisible()

    // O que se baixa é o que o editor mostra.
    await page.locator('.cm-content').fill(svg)
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('download').click()])
    expect((await import('node:fs')).readFileSync(await download.path(), 'utf8')).toBe(svg)

    await page.getByTestId('restore').click()
    await expect(page.getByTestId('edited')).toHaveCount(0)
    expect(await editorText(page)).toBe(generated)
    await expect(page.getByTestId('invalid')).toHaveCount(0)
  })

  test('mudar os quadros com o texto editado não apaga a edição', async ({ page }) => {
    await loadMove(page)
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect id="keep" width="5" height="5"/></svg>'
    await page.locator('.cm-content').fill(svg)
    await page.getByTestId('frame-item').nth(0).getByTestId('frame-right').click()
    await expect(page.getByTestId('edited')).toBeVisible()
    expect(await editorText(page)).toBe(svg)
  })
})

test.describe('movimento reduzido', () => {
  test.use({ reducedMotion: 'reduce' })

  test('a prévia começa pausada e diz por quê', async ({ page }) => {
    await loadMove(page)
    await expect(page.getByTestId('reduced-motion')).toBeVisible()
    await expect(page.getByTestId('play-toggle')).toHaveAttribute('aria-pressed', 'false')
    await expect.poll(async () => (await animations(page)).map((a) => a.state)).toEqual(['paused'])
    await page.getByTestId('play-toggle').click()
    await expect.poll(async () => (await animations(page)).map((a) => a.state)).toEqual(['running'])
  })
})
