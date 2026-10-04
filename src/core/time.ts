import type { FrameTiming } from './types.ts'

/** Nenhum trecho fica menor que isto: peso zero faria dois quadros caírem no mesmo instante. */
export const MIN_WEIGHT = 0.05

export interface Keyframes {
  /** Posição de cada quadro, em % (0 a 100). */
  positions: number[]
  /** Se há um keyframe extra a 100% repetindo o último quadro (a espera do fim). */
  holds: boolean
}

export const weightOf = (timing: FrameTiming[] | undefined, i: number) => {
  const w = timing?.[i]?.weight
  return typeof w === 'number' && Number.isFinite(w) ? Math.max(MIN_WEIGHT, w) : 1
}

/**
 * Onde cada quadro cai no tempo. O trecho `i` (do quadro `i` ao `i + 1`) pesa `weight`, e
 * `hold` é a espera no fim. Com todos os pesos 1 e sem espera, os quadros ficam igualmente
 * espaçados, como sempre foi.
 */
export function keyframePositions(frames: number, timing?: FrameTiming[], hold = 0): Keyframes {
  const wait = Number.isFinite(hold) ? Math.max(0, hold) : 0
  const weights = Array.from({ length: Math.max(0, frames - 1) }, (_, i) => weightOf(timing, i))
  const total = weights.reduce((a, b) => a + b, 0) + wait

  const positions: number[] = []
  let elapsed = 0
  for (let i = 0; i < frames; i++) {
    positions.push(total === 0 ? 0 : (100 * elapsed) / total)
    elapsed += weights[i] ?? 0
  }
  return { positions, holds: wait > 0 && frames > 0 }
}
