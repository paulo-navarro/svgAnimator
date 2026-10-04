import { matchFrames } from './match.ts'
import type { Frame, Key, Track, Warning } from './types.ts'
import { ANIMATABLE, canonical, readProperty, transformFunctions } from './values.ts'

/**
 * Uma track por (elemento, propriedade) em que o valor muda entre quadros. Cada track
 * tem uma key por quadro, na posição do quadro: quadro sem a propriedade fica com
 * `value: undefined` em vez de sumir da lista (o desalinhamento do código de 2021).
 */
export function buildTracks(frames: Frame[]): { tracks: Track[]; warnings: Warning[] } {
  const { ids, indexes, warnings } = matchFrames(frames)
  const tracks: Track[] = []

  for (const id of ids) {
    for (const property of ANIMATABLE) {
      const keys: Key[] = indexes.map((index, frame) => {
        const node = index.byId.get(id)
        return { frame, value: node ? readProperty(node, property) : undefined }
      })

      // Um transform inválido não vale como valor: avisa e trata como desconhecido.
      if (property === 'transform') {
        for (const key of keys) {
          if (key.value !== undefined && transformFunctions(key.value) === null) {
            warnings.push({ code: 'invalid-transform', id, frame: key.frame, message: `quadro ${key.frame + 1}: transform inválido em "${id}" (${key.value.trim()}); ignorado` })
            key.value = undefined
          }
        }
      }

      const known = keys.filter((k) => k.value !== undefined)
      if (known.length < 2) continue
      if (new Set(known.map((k) => canonical(property, k.value as string))).size < 2) continue

      tracks.push({ id, property, keys })
    }
  }

  return { tracks, warnings }
}
