import type { SvgNode } from './types.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'
const XLINK_NS = 'http://www.w3.org/1999/xlink'

const escapeAttr = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')
const escapeText = (v: string) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;')

function usesXlink(node: SvgNode): boolean {
  return (
    Object.keys(node.attrs).some((a) => a.startsWith('xlink:')) ||
    node.children.some((c) => typeof c !== 'string' && usesXlink(c))
  )
}

function write(node: SvgNode, depth: number): string {
  const pad = '  '.repeat(depth)
  const attrs = Object.entries(node.attrs)
    .map(([k, v]) => ` ${k}="${escapeAttr(v)}"`)
    .join('')

  if (node.children.length === 0) return `${pad}<${node.tag}${attrs} />`

  // Texto (title, text, style...) fica na mesma linha, sem mexer no que está dentro.
  if (node.children.every((c) => typeof c === 'string')) {
    return `${pad}<${node.tag}${attrs}>${escapeText(node.children.join(''))}</${node.tag}>`
  }

  const inner = node.children
    .map((c) => (typeof c === 'string' ? (c.trim() === '' ? '' : `${'  '.repeat(depth + 1)}${escapeText(c.trim())}`) : write(c, depth + 1)))
    .filter((line) => line !== '')
    .join('\n')
  return `${pad}<${node.tag}${attrs}>\n${inner}\n${pad}</${node.tag}>`
}

/** O quadro como texto de SVG, sempre igual para a mesma entrada. A raiz ganha os `xmlns` que faltarem. */
export function serialize(root: SvgNode): string {
  const attrs: Record<string, string> = { xmlns: SVG_NS, ...root.attrs }
  if (usesXlink(root) && !attrs['xmlns:xlink']) attrs['xmlns:xlink'] = XLINK_NS
  return write({ ...root, attrs }, 0)
}
