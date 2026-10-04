import type { Direction } from '../core/index.ts'
import { MIN_WEIGHT } from '../core/index.ts'

/**
 * O instante (em ms, contado desde o começo da animação, atraso incluído) em que a
 * animação está no ponto `q` (0 a 1) do seu percurso. Em `reverse` o percurso é lido de
 * trás para a frente: o ponto 0 da linha do tempo é o fim da iteração.
 */
export function progressToTime(q: number, s: { duration: number; delay: number; direction: Direction }): number {
  const clamped = Math.min(0.9999, Math.max(0, q))
  const backwards = s.direction === 'reverse' || s.direction === 'alternate-reverse'
  return (s.delay + (backwards ? 1 - clamped : clamped) * s.duration) * 1000
}

/**
 * Novo peso para o bloco `index` quando o usuário arrasta a borda dele até ocupar a fração
 * `fraction` do tempo total. Os outros blocos mantêm os pesos, então encolhem ou crescem
 * proporcionalmente. `weights` tem um peso por bloco (os trechos e, por último, a espera).
 */
export function resizeWeight(weights: number[], index: number, fraction: number): number {
  const others = weights.reduce((sum, w, i) => (i === index ? sum : sum + w), 0)
  const f = Math.min(0.95, Math.max(0.01, fraction))
  const w = (f * others) / (1 - f)
  return Math.max(0, Math.round(w * 100) / 100)
}

/** O próximo (ou anterior) quadro-chave em relação à posição atual, em %. `null` se não há. */
export function stepKeyframe(positions: number[], current: number, direction: 1 | -1): number | null {
  const EPS = 0.01
  const candidates = direction === 1 ? positions.filter((p) => p > current + EPS) : positions.filter((p) => p < current - EPS)
  if (candidates.length === 0) return null
  return direction === 1 ? Math.min(...candidates) : Math.max(...candidates)
}

export { MIN_WEIGHT }
