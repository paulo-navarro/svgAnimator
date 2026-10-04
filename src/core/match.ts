import type { Frame, SvgNode, Warning } from './types.ts'

/** Elementos que não desenham nada e não precisam de `id` para o aviso de "sem id". */
const IGNORED_WITHOUT_ID = new Set(['title', 'desc', 'defs', 'metadata', 'stop'])

export interface FrameIndex {
  /** O primeiro elemento de cada `id`, sem contar a raiz. */
  byId: Map<string, SvgNode>
  /** Ids que aparecem mais de uma vez no quadro. */
  duplicates: string[]
  /** Elementos sem `id`, que por isso não são animados. */
  withoutId: number
}

/** Percorre o quadro em ordem de documento. Cada quadro é um documento: `id` repetido entre quadros não conta. */
export function indexFrame(frame: Frame): FrameIndex {
  const byId = new Map<string, SvgNode>()
  const duplicates: string[] = []
  let withoutId = 0

  const walk = (node: SvgNode) => {
    for (const child of node.children) {
      if (typeof child === 'string') continue
      const id = child.attrs.id
      if (id) {
        if (byId.has(id)) duplicates.push(id)
        else byId.set(id, child)
      } else if (!IGNORED_WITHOUT_ID.has(child.tag)) {
        withoutId++
      }
      walk(child)
    }
  }
  walk(frame.root)

  return { byId, duplicates, withoutId }
}

export interface Matching {
  /** Os ids do primeiro quadro, em ordem de documento. São os candidatos a animar. */
  ids: string[]
  indexes: FrameIndex[]
  warnings: Warning[]
}

/** O casamento entre quadros é por `id`, e o primeiro quadro é a base. */
export function matchFrames(frames: Frame[]): Matching {
  const indexes = frames.map(indexFrame)
  const base = indexes[0]
  const ids = base ? [...base.byId.keys()] : []
  const warnings: Warning[] = []

  indexes.forEach((index, i) => {
    if (index.withoutId > 0) {
      warnings.push({
        code: 'no-id',
        frame: i,
        message: `quadro ${i + 1}: ${index.withoutId} elemento${index.withoutId > 1 ? 's' : ''} sem id não será animado`,
      })
    }
    for (const id of new Set(index.duplicates)) {
      warnings.push({ code: 'duplicate-id', frame: i, id, message: `quadro ${i + 1}: o id "${id}" aparece mais de uma vez; vale o primeiro` })
    }
  })

  for (const id of ids) {
    const missing = indexes.flatMap((index, i) => (index.byId.has(id) ? [] : [i + 1]))
    if (missing.length > 0) {
      warnings.push({ code: 'missing-in-frame', id, message: `"${id}" não existe no${missing.length > 1 ? 's quadros' : ' quadro'} ${missing.join(', ')}` })
    }
  }

  const known = new Set(ids)
  const later = new Map<string, number[]>()
  indexes.forEach((index, i) => {
    if (i === 0) return
    for (const id of index.byId.keys()) if (!known.has(id)) later.set(id, [...(later.get(id) ?? []), i + 1])
  })
  for (const [id, where] of later) {
    warnings.push({ code: 'only-in-later-frames', id, message: `"${id}" só existe no${where.length > 1 ? 's quadros' : ' quadro'} ${where.join(', ')}, não no primeiro; não será animado` })
  }

  return { ids, indexes, warnings }
}
