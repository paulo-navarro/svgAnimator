import { expect, test } from '@playwright/test'

test('a página abre com o título, o cabeçalho e o lugar de enviar quadros', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('SVG Animator')
  await expect(page.getByRole('heading', { name: 'SVG ANIMATOR', level: 1 })).toBeVisible()
  await expect(page.getByTestId('file-input')).toBeAttached()
})
