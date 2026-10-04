import { expect, type Page } from '@playwright/test'

export type Upload = { name: string; mimeType: string; buffer: Buffer }

/** Um quadro das fixtures do core, servido pelo próprio Vite. */
export async function fixture(page: Page, name: string, pad = 0): Promise<Upload> {
  const res = await page.request.get(`/src/core/__fixtures__/${name}.svg`)
  let text = await res.text()
  // Um comentário grande faz o arquivo demorar mais para ler: a leitura dele termina por último.
  if (pad > 0) text = text.replace('<svg', `<!-- ${'x'.repeat(pad)} -->\n<svg`)
  return { name: `${name}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(text) }
}

export const inline = (name: string, body: string): Upload => ({
  name,
  mimeType: 'image/svg+xml',
  buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`),
})

export async function send(page: Page, files: Upload[]) {
  await page.getByTestId('file-input').setInputFiles(files)
}

export const names = (page: Page) => page.getByTestId('frame-name').allTextContents()
export const editorText = (page: Page) => page.locator('.cm-content').innerText()

/** O estado das animações dentro do iframe da cena. */
export const animations = (page: Page) =>
  page.evaluate(() => {
    const doc = (document.querySelector('[data-testid=scene]') as HTMLIFrameElement).contentDocument!
    return doc.getAnimations().map((a) => ({ state: a.playState, time: Number(a.currentTime) }))
  })

export async function loadMove(page: Page) {
  await page.goto('/')
  await send(page, [await fixture(page, 'move-1'), await fixture(page, 'move-2'), await fixture(page, 'move-3')])
  await expect(page.getByTestId('frame-item')).toHaveCount(3)
  await expect(page.getByTestId('scene')).toBeVisible()
}

/** O centro (no espaço do desenho) de um elemento da cena, com a animação onde estiver. */
export const centerX = (page: Page, id: string) =>
  page.evaluate((id) => {
    const doc = (document.querySelector('[data-testid=scene]') as HTMLIFrameElement).contentDocument!
    const b = (doc.getElementById(id) as unknown as SVGGraphicsElement).getBBox()
    return b.x + b.width / 2
  }, id)

/** Onde a cabeça de reprodução está, de 0 a 1. */
export const progress = async (page: Page) => Number(await page.getByTestId('playhead').getAttribute('data-progress'))
