import { describe, expect, it } from 'vitest'
import { inverseEasing } from './easing.ts'
import { interpolator } from './path.ts'
import { planPath } from './paths.ts'
import { slotKeyframes } from './flipbook.ts'
import type { Track } from './types.ts'

const shape = (d: string) => d.replace(/[^A-Za-z]/g, '').toUpperCase()

describe('interpolator: mesma estrutura', () => {
  const f = interpolator('M 0 0 L 40 0 L 40 20 Z', 'M 10 10 L 80 10 L 80 60 Z', true)!

  it('é uma conta simples, que preserva a estrutura', () => {
    expect(f.kind).toBe('exact')
    expect(f.at(0.5)).toBe('M 5 5 L 60 5 L 60 40 Z')
    expect(f.at(0.25)).toBe('M 2.5 2.5 L 50 2.5 L 50 30 Z')
  })

  it('relativo e absoluto se casam: o resultado sai em absoluto', () => {
    const g = interpolator('M 0 0 l 40 0 l 0 20 z', 'M 0 0 L 80 0 L 80 40 Z', true)!
    expect(g.kind).toBe('exact')
    expect(g.at(0.5)).toBe('M 0 0 L 60 0 L 60 30 Z')
  })

  it('curvas continuam curvas', () => {
    const g = interpolator('M 0 0 C 0 10 10 10 10 0', 'M 0 0 C 0 30 10 30 10 0', true)!
    expect(g.at(0.5)).toBe('M 0 0 C 0 20 10 20 10 0')
  })

  it('a bandeira do arco não é interpolada: vai para a do ponto mais próximo', () => {
    const g = interpolator('M 0 0 A 5 5 0 0 1 10 0', 'M 0 0 A 5 5 0 1 0 20 0', true)!
    expect(g.at(0.25)).toBe('M 0 0 A 5 5 0 0 1 12.5 0')
    expect(g.at(0.75)).toBe('M 0 0 A 5 5 0 1 0 17.5 0'.replace('17.5', '17.5'))
  })

  it('não precisa do flubber: funciona com o morph desligado', () => {
    expect(interpolator('M 0 0 L 10 0', 'M 0 0 L 20 0', false)?.kind).toBe('exact')
  })
})

describe('interpolator: estruturas diferentes', () => {
  const a = 'M 10 10 L 90 10 L 50 90 Z'
  const b = 'M 50 10 C 90 10, 90 90, 50 90 C 10 90, 10 10, 50 10 Z'

  it('usa o flubber, e todos os passos do meio têm a mesma estrutura entre si', () => {
    const f = interpolator(a, b, true)!
    expect(f.kind).toBe('morph')
    const shapes = [0.2, 0.4, 0.6, 0.8].map((t) => shape(f.at(t)))
    expect(new Set(shapes).size).toBe(1)
    expect(f.at(0.5).startsWith('M')).toBe(true)
  })

  it('os números vêm arredondados, não com 15 casas', () => {
    const numbers = interpolator(a, b, true)!.at(0.37).match(/-?\d+(?:\.\d+)?/g)!
    expect(numbers.length).toBeGreaterThan(10)
    expect(numbers.every((n) => (n.split('.')[1] ?? '').length <= 3)).toBe(true)
  })

  it('com o morph desligado, não interpola', () => {
    expect(interpolator(a, b, false)).toBeNull()
  })

  it('aceita path aberto e path com vários subpaths', () => {
    expect(interpolator('M 0 0 L 10 10', 'M 0 0 L 20 5 L 30 30', true)?.kind).toBe('morph')
    expect(interpolator('M 0 0 L 10 0 L 10 10 Z M 30 0 L 40 0 L 40 10 Z', 'M 0 0 L 10 0 L 10 10 L 0 10 Z', true)?.kind).toBe('morph')
  })

  it('texto que não é path devolve null, sem lançar', () => {
    expect(interpolator('lixo', a, true)).toBeNull()
    expect(interpolator(a, '', true)).toBeNull()
    expect(interpolator('L 10 10', a, true)).toBeNull() // path tem que começar com M
  })
})

describe('inverseEasing', () => {
  it('linear, steps e nome desconhecido não deformam nada', () => {
    for (const e of [undefined, 'linear', 'steps(4)', 'step-end', 'coisa']) expect(inverseEasing(e)(0.3)).toBe(0.3)
  })

  it('devolve o instante em que o easing chega ao progresso pedido', () => {
    // ease-in-out é simétrico e devagar nas pontas: metade do progresso em metade do tempo,
    // e um quarto do progresso só depois de um quarto do tempo.
    const inv = inverseEasing('ease-in-out')
    expect(inv(0.5)).toBeCloseTo(0.5, 2)
    expect(inv(0.25)).toBeGreaterThan(0.25)
    expect(inv(0.75)).toBeLessThan(0.75)
    expect(inv(0)).toBe(0)
    expect(inv(1)).toBe(1)
  })

  it('ease-in demora para começar; ease-out começa rápido', () => {
    expect(inverseEasing('ease-in')(0.2)).toBeGreaterThan(0.2)
    expect(inverseEasing('ease-out')(0.2)).toBeLessThan(0.2)
  })

  it('é a inversa de verdade: aplicar o easing ao tempo devolve o progresso', () => {
    const [x1, y1, x2, y2] = [0.4, 0, 0.2, 1]
    const bez = (t: number, a: number, b: number) => 3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3
    const inv = inverseEasing('cubic-bezier(0.4, 0, 0.2, 1)')
    for (const p of [0.1, 0.3, 0.5, 0.8]) {
      const time = inv(p)
      // acha t da curva com x(t) = time e confere que y(t) = p
      let [lo, hi] = [0, 1]
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2
        if (bez(mid, x1, x2) < time) lo = mid
        else hi = mid
      }
      expect(bez(lo, y1, y2)).toBeCloseTo(p, 2)
    }
  })

  it('aguenta sobrepasso (y fora de 0 a 1)', () => {
    const inv = inverseEasing('cubic-bezier(0.5, -0.5, 0.5, 1.5)')
    expect(inv(0.5)).toBeCloseTo(0.5, 1)
    expect(inv(0.9)).toBeLessThan(1)
  })
})

describe('planPath', () => {
  const track = (values: (string | undefined)[]): Track => ({ id: 'p', property: 'd', keys: values.map((value, frame) => ({ frame, value })) })
  const positions = [0, 50, 100]
  const linear = () => 'linear'
  const A = 'M 0 0 L 40 0 L 40 20 Z'
  const A2 = 'M 10 10 L 80 10 L 80 60 Z'
  const B = 'M 0 0 L 40 0 L 40 20 L 0 20 Z'

  it('só nos trechos de estrutura diferente, no modo nativo', () => {
    const plan = planPath(track([A, A2, B]), positions, linear, 4, 'mismatched', true)
    expect(plan.samples.filter((s) => s.key).map((s) => s.pos)).toEqual([0, 50, 100])
    // Trecho 1 (A -> A2) é a mesma estrutura: fica com o navegador. Trecho 2 (A2 -> B) ganha 3 passos.
    expect(plan.samples.filter((s) => !s.key).map((s) => s.pos)).toEqual([62.5, 75, 87.5])
    expect([plan.exact, plan.morphed, plan.failed]).toEqual([0, 1, 0])
  })

  it('todos os trechos, no flipbook', () => {
    const plan = planPath(track([A, A2, B]), positions, linear, 4, 'all', true)
    expect(plan.samples).toHaveLength(3 + 6)
    expect([plan.exact, plan.morphed]).toEqual([1, 1])
    expect(plan.samples.map((s) => s.pos)).toEqual([...plan.samples.map((s) => s.pos)].sort((a, b) => a - b))
  })

  it('os passos seguem o easing do trecho', () => {
    const plan = planPath(track([A, A2]), [0, 100], () => 'ease-in', 4, 'all', true)
    const middle = plan.samples.filter((s) => !s.key).map((s) => s.pos)
    // ease-in começa devagar: os passos se juntam no fim do trecho.
    expect(middle[0]).toBeGreaterThan(25)
    expect(middle[2]).toBeGreaterThan(75)
  })

  it('quadro sem `d` no meio: o trecho vai do anterior ao seguinte', () => {
    const plan = planPath(track([A, undefined, A2]), positions, linear, 2, 'all', true)
    expect(plan.samples.map((s) => [s.pos, s.key])).toEqual([[0, true], [50, false], [100, true]])
  })

  it('o que não interpola conta como falha, e não trava o resto', () => {
    const plan = planPath(track([A, 'lixo', A2]), positions, linear, 3, 'all', true)
    expect(plan.failed).toBe(2)
    expect(plan.samples.filter((s) => s.key)).toHaveLength(3)
  })

  it('sem o morph, trecho de estrutura diferente falha', () => {
    expect(planPath(track([A, B]), [0, 100], linear, 3, 'mismatched', false).failed).toBe(1)
  })
})

describe('slotKeyframes', () => {
  const positions = (css: string) => [...css.matchAll(/^ {2}([\d.]+)% \{\n {4}visibility: (\w+);/gm)].map((m) => [Number(m[1]), m[2]])

  it('um passo do meio: escondido, aparece na fatia, some', () => {
    const css = slotKeyframes('f', 25, 50)
    expect(positions(css)).toEqual([[0, 'hidden'], [24.999, 'hidden'], [25, 'visible'], [49.999, 'visible'], [50, 'hidden'], [100, 'hidden']])
  })

  it('o primeiro passo já começa visível em 0%', () => {
    expect(positions(slotKeyframes('f', 0, 25))).toEqual([[0, 'visible'], [24.999, 'visible'], [25, 'hidden'], [100, 'hidden']])
  })

  it('o último passo fica visível até o fim', () => {
    expect(positions(slotKeyframes('f', 75, 100))).toEqual([[0, 'hidden'], [74.999, 'hidden'], [75, 'visible'], [100, 'visible']])
  })

  it('o último quadro de 100% a 100% aparece só no instante final (e não repete posição)', () => {
    const p = positions(slotKeyframes('f', 100, 100))
    expect(p.at(-1)).toEqual([100, 'visible'])
    expect(new Set(p.map((x) => x[0])).size).toBe(p.length)
  })

  it('nunca escreve `step-end`: a troca não depende da direção da animação', () => {
    expect(slotKeyframes('f', 25, 50)).not.toContain('step')
  })
})
