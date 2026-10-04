import type { SvgNode } from './types.ts'
import type { PathSample } from './paths.ts'

/** O id do elemento que mostra o passo `k` do flipbook (o 0 é o elemento original). */
export const copyId = (id: string, k: number) => `${id}__fb${k}`

/**
 * Põe, logo depois de cada elemento do flipbook, as cópias dele: o mesmo elemento com o `d` de
 * cada passo, escondidas (`visibility="hidden"`). Escondidas por atributo para que, sem
 * animação (movimento reduzido, CSS desligado), só apareça o quadro do original.
 */
export function withFlipbookCopies(node: SvgNode, plans: Map<string, PathSample[]>): SvgNode {
  const children = node.children.flatMap((child): (SvgNode | string)[] => {
    if (typeof child === 'string') return [child]
    const inner = withFlipbookCopies(child, plans)
    const samples = child.attrs.id ? plans.get(child.attrs.id) : undefined
    if (!samples) return [inner]
    return [inner, ...samples.slice(1).map((s, i) => ({ ...inner, attrs: { ...inner.attrs, id: copyId(child.attrs.id, i + 1), d: s.d, visibility: 'hidden' } }))]
  })
  return { ...node, children }
}

/** Uma folga de nada no tempo, para o elemento aparecer e sumir sem depender de o navegador respeitar `step-end` ao contrário (direção reversa). */
const EDGE = 0.001

/**
 * O `@keyframes` de um passo: `visibility` visível só na fatia `[start, end]` (em %). Os trechos
 * entre valores iguais ficam constantes, então funciona nas duas direções da animação.
 */
export function slotKeyframes(name: string, start: number, end: number): string {
  const points: [number, 'visible' | 'hidden'][] = []
  if (start > 0) points.push([0, 'hidden'], [Math.max(0, start - EDGE), 'hidden'])
  points.push([start, 'visible'])
  if (end >= 100) points.push([100, 'visible'])
  else {
    if (end - EDGE > start) points.push([end - EDGE, 'visible'])
    points.push([end, 'hidden'], [100, 'hidden'])
  }

  const seen = new Set<number>()
  const lines: string[] = []
  for (const [pos, value] of points) {
    const p = Math.round(pos * 1e4) / 1e4
    if (seen.has(p)) continue
    seen.add(p)
    lines.push(`  ${p}% {`, `    visibility: ${value};`, '  }')
  }
  return `@keyframes ${name} {\n${lines.join('\n')}\n}`
}
