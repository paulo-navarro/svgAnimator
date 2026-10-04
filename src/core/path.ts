import svgpath from 'svgpath'
import * as flubberModule from 'flubber'
import { pathShape } from './values.ts'

// No navegador (Vite) o flubber vem como módulo ES; no Node (testes) é CommonJS e só existe o `default`.
const flubber = flubberModule as unknown as { interpolate?: typeof flubberModule.interpolate; default?: { interpolate: typeof flubberModule.interpolate } }
const flubberInterpolate = flubber.interpolate ?? flubber.default?.interpolate

type Segment = (string | number)[]

/** Os segmentos do path em coordenadas absolutas, `S` e `T` desdobrados. `null` se o texto não é um path. */
function segments(d: string): Segment[] | null {
  const out: Segment[] = []
  try {
    svgpath(d).abs().unshort().iterate((segment) => {
      out.push([...segment])
    })
  } catch {
    return null
  }
  return out.length > 0 && out[0][0] === 'M' ? out : null
}

const round = (n: number, decimals: number) => {
  const k = 10 ** decimals
  return Math.round(n * k) / k
}

function write(segs: Segment[], decimals: number): string {
  return segs.map((s) => (s.length === 1 ? String(s[0]) : `${s[0]} ${s.slice(1).map((n) => round(n as number, decimals)).join(' ')}`)).join(' ')
}

/** A caixa (pontos de chegada dos segmentos) de um ou mais paths, para dimensionar a amostragem do flubber. */
function diagonal(...paths: Segment[][]): number {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const segs of paths) {
    let x = 0
    let y = 0
    for (const s of segs) {
      const n = s.slice(1) as number[]
      if (s[0] === 'H') x = n[0]
      else if (s[0] === 'V') y = n[0]
      else if (n.length >= 2) [x, y] = [n[n.length - 2], n[n.length - 1]]
      else continue
      ;[minX, minY, maxX, maxY] = [Math.min(minX, x), Math.min(minY, y), Math.max(maxX, x), Math.max(maxY, y)]
    }
  }
  return Number.isFinite(minX) ? Math.hypot(maxX - minX, maxY - minY) : 0
}

export interface Interpolator {
  /** `exact`: mesma estrutura, contas em cima dos números do path. `morph`: estruturas diferentes, via flubber. */
  kind: 'exact' | 'morph'
  /** O path no ponto `t` (entre 0 e 1). Só se chama com 0 < t < 1: as pontas são os paths originais. */
  at: (t: number) => string
}

/** Quantas casas guardar, conforme o tamanho do desenho: coordenada de 0 a 100 pede 2, de 0 a 5000 basta 1. */
const decimalsFor = (diag: number) => (diag >= 500 ? 1 : diag >= 50 ? 2 : 3)

/**
 * O que gera os paths do meio entre `a` e `b`. Com a mesma estrutura, é uma conta simples que
 * preserva as curvas. Com estruturas diferentes, o flubber amostra os dois em pontos e os casa
 * (a curva vira polígono fino); `allowMorph` desliga isso. `null` se não deu.
 */
export function interpolator(a: string, b: string, allowMorph: boolean): Interpolator | null {
  const sa = segments(a)
  const sb = segments(b)
  if (!sa || !sb) return null
  const diag = diagonal(sa, sb)
  const decimals = decimalsFor(diag)

  if (pathShape(a) === pathShape(b) && sa.length === sb.length && sa.every((s, i) => s[0] === sb[i][0])) {
    return {
      kind: 'exact',
      at: (t) =>
        write(
          sa.map((s, i) => {
            if (s.length === 1) return s
            const arc = s[0] === 'A'
            return [s[0], ...s.slice(1).map((v, j) => (arc && (j === 3 || j === 4) ? (t < 0.5 ? v : sb[i][j + 1]) : (v as number) + ((sb[i][j + 1] as number) - (v as number)) * t))]
          }),
          decimals,
        ),
    }
  }

  if (!allowMorph || !flubberInterpolate || diag === 0) return null
  try {
    const f = flubberInterpolate(a, b, { maxSegmentLength: Math.max(diag / 60, 0.05) })
    // O flubber devolve números com 15 casas; arredonda sem mexer no resto do texto.
    const trim = (d: string) => d.replace(/-?\d*\.\d+(?:e[+-]?\d+)?/gi, (m) => String(round(parseFloat(m), decimals)))
    f(0.5) // falha cedo, aqui, se o par não for suportado
    return { kind: 'morph', at: (t) => trim(f(t)) }
  } catch {
    return null
  }
}
