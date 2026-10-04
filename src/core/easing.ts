import { fmt } from './numbers.ts'

const PRESETS = new Set(['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end'])
const NUM = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?'
const BEZIER = new RegExp(`^cubic-bezier\\(\\s*(${NUM})\\s*,\\s*(${NUM})\\s*,\\s*(${NUM})\\s*,\\s*(${NUM})\\s*\\)$`)
const STEPS = /^steps\(\s*(\d+)\s*(?:,\s*(start|end|jump-start|jump-end|jump-none|jump-both)\s*)?\)$/

/**
 * Valida um easing e o devolve normalizado, ou `null`. Este texto vai parar dentro do CSS
 * gerado e pode vir de um projeto importado, então só passa o que a gramática reconhece:
 * nada de `;`, `}` ou `url()`.
 */
export function parseEasing(text: string): string | null {
  const t = text.trim().toLowerCase()
  if (PRESETS.has(t)) return t

  const b = BEZIER.exec(t)
  if (b) {
    const [x1, y1, x2, y2] = b.slice(1).map(Number)
    // O CSS exige x entre 0 e 1; y pode passar disso (efeito de mola). Limito para não gerar absurdos.
    if (![x1, y1, x2, y2].every(Number.isFinite) || x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1) return null
    if ([y1, y2].some((y) => y < -10 || y > 10)) return null
    return `cubic-bezier(${fmt(x1)}, ${fmt(y1)}, ${fmt(x2)}, ${fmt(y2)})`
  }

  const s = STEPS.exec(t)
  if (s) {
    const n = Number(s[1])
    if (n < 1 || n > 1000) return null
    return s[2] ? `steps(${n}, ${s[2]})` : `steps(${n})`
  }

  return null
}

const CURVES: Record<string, [number, number, number, number]> = {
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
}

/**
 * A função inversa de um easing: dado o progresso que se quer (0 a 1), o instante (0 a 1) em
 * que o easing chega nele. Serve para espaçar os quadros do flipbook e os passos do morph de
 * modo que o movimento siga o easing do trecho. `linear`, `steps` e o que não for curva não
 * deformam nada.
 */
export function inverseEasing(easing: string | undefined): (progress: number) => number {
  const identity = (p: number) => p
  if (!easing) return identity
  let curve = CURVES[easing]
  if (!curve) {
    const m = /^cubic-bezier\(([^)]*)\)$/.exec(easing)
    const n = m?.[1].split(',').map(Number)
    if (!n || n.length !== 4 || !n.every(Number.isFinite)) return identity
    curve = n as [number, number, number, number]
  }

  const [x1, y1, x2, y2] = curve
  const bez = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3
  const N = 256
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i <= N; i++) {
    xs.push(bez(i / N, x1, x2))
    ys.push(bez(i / N, y1, y2))
  }

  return (p) => {
    if (p <= 0) return 0
    if (p >= 1) return 1
    // Primeira vez que a curva chega em `p` (com sobrepasso ela pode chegar mais de uma).
    for (let i = 1; i <= N; i++) {
      if (ys[i] >= p) {
        const span = ys[i] - ys[i - 1]
        const k = span === 0 ? 0 : (p - ys[i - 1]) / span
        return xs[i - 1] + (xs[i] - xs[i - 1]) * k
      }
    }
    return 1
  }
}
