import { indexFrame } from './match.ts'
import type { Frame, SvgNode } from './types.ts'

const NO_ID_NEEDED = new Set(['title', 'desc', 'defs', 'metadata', 'stop', 'style'])

/**
 * Dá um `id` (`pos-1-0-2`, o caminho pela árvore) aos elementos que não têm, para casá-los
 * entre quadros pela posição. Só funciona quando os quadros têm a mesma estrutura: um
 * elemento a mais num quadro desloca os seguintes e casa o errado, por isso o app avisa.
 */
export function withPositionIds(frames: Frame[]): { frames: Frame[]; assigned: number } {
  let assigned = 0

  const visit = (node: SvgNode, path: number[], taken: Set<string>): SvgNode => {
    let index = 0
    const children = node.children.map((child) => {
      if (typeof child === 'string') return child
      const here = [...path, index++]
      const copy = visit(child, here, taken)
      if (copy.attrs.id || NO_ID_NEEDED.has(copy.tag)) return copy
      let id = `pos-${here.join('-')}`
      while (taken.has(id)) id += 'x'
      taken.add(id)
      assigned++
      return { ...copy, attrs: { id, ...copy.attrs } }
    })
    return { ...node, children }
  }

  const out = frames.map((frame) => {
    const taken = new Set(indexFrame(frame).byId.keys())
    return { ...frame, root: visit(frame.root, [], taken) }
  })
  return { frames: out, assigned }
}
