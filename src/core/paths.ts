import { inverseEasing } from './easing.ts'
import { interpolator } from './path.ts'
import type { Track } from './types.ts'
import { pathShape } from './values.ts'

export interface PathSample {
  /** Posição no tempo, em %. */
  pos: number
  d: string
  /** `true` para os quadros de verdade; `false` para os passos intermediários. */
  key: boolean
}

export interface PathPlan {
  samples: PathSample[]
  /** Trechos interpolados por conta simples (mesma estrutura). */
  exact: number
  /** Trechos interpolados pelo flubber (estruturas diferentes). */
  morphed: number
  /** Trechos que não deu para interpolar. */
  failed: number
}

/**
 * Os paths intermediários de uma faixa de `d`. Cada trecho entre dois quadros vira `steps`
 * pedaços, espaçados no tempo de modo que o movimento siga o easing do trecho.
 * `only: 'mismatched'` (CSS nativo) só interpola onde o navegador não consegue sozinho, ou
 * seja, onde a estrutura muda; `'all'` (flipbook) interpola todos os trechos.
 */
export function planPath(
  track: Track,
  positions: number[],
  easingOf: (frame: number) => string | undefined,
  steps: number,
  only: 'mismatched' | 'all',
  allowMorph: boolean,
): PathPlan {
  const known = track.keys.filter((k): k is { frame: number; value: string } => k.value !== undefined)
  const plan: PathPlan = { samples: [], exact: 0, morphed: 0, failed: 0 }

  known.forEach((key, i) => {
    plan.samples.push({ pos: positions[key.frame], d: key.value, key: true })
    const next = known[i + 1]
    if (!next) return

    const mismatched = pathShape(key.value) !== pathShape(next.value)
    if (only === 'mismatched' && !mismatched) return
    const f = interpolator(key.value, next.value, allowMorph)
    if (!f) {
      plan.failed++
      return
    }
    if (f.kind === 'exact') plan.exact++
    else plan.morphed++

    const [start, end] = [positions[key.frame], positions[next.frame]]
    const timeAt = inverseEasing(easingOf(key.frame))
    let last = start
    for (let j = 1; j < steps; j++) {
      const pos = Math.round((start + (end - start) * timeAt(j / steps)) * 1e4) / 1e4
      if (pos <= last || pos >= end) continue // dois passos no mesmo instante não valem
      plan.samples.push({ pos, d: f.at(j / steps), key: false })
      last = pos
    }
  })

  return plan
}
