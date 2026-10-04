/** O CSS de dentro dos `<style>` de um SVG, sem o recuo comum. Para o botão "Copiar CSS". */
export function extractCss(svg: string): string {
  const blocks = [...svg.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1].replace(/^\n+|\s+$/g, ''))
  return blocks.map(dedent).join('\n\n')
}

function dedent(text: string): string {
  const lines = text.split('\n')
  const indents = lines.filter((l) => l.trim() !== '').map((l) => /^ */.exec(l)![0].length)
  const strip = indents.length ? Math.min(...indents) : 0
  return lines.map((l) => l.slice(Math.min(strip, /^ */.exec(l)![0].length))).join('\n')
}

/** Um nome de arquivo para baixar. */
export const DOWNLOAD_NAME = 'animacao.svg'
