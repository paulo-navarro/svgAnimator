import { describe, expect, it } from 'vitest'
import { keyframePositions, MIN_WEIGHT } from './time.ts'
import { parseEasing } from './easing.ts'

describe('keyframePositions', () => {
  it('sem pesos, os quadros ficam igualmente espaçados (como sempre foi)', () => {
    expect(keyframePositions(3).positions).toEqual([0, 50, 100])
    expect(keyframePositions(2).positions).toEqual([0, 100])
    expect(keyframePositions(5).positions).toEqual([0, 25, 50, 75, 100])
    expect(keyframePositions(3).holds).toBe(false)
  })

  it('o peso de um trecho estica ou encolhe o tempo até o próximo quadro', () => {
    // 1 -> 2 pesa 3, 2 -> 3 pesa 1: o quadro do meio cai a 75%.
    expect(keyframePositions(3, [{ weight: 3 }, { weight: 1 }, { weight: 1 }]).positions).toEqual([0, 75, 100])
  })

  it('o peso do último quadro não conta: ele não começa trecho', () => {
    expect(keyframePositions(3, [{ weight: 1 }, { weight: 1 }, { weight: 99 }]).positions).toEqual([0, 50, 100])
  })

  it('a espera do fim empurra o último quadro para antes de 100%', () => {
    const k = keyframePositions(3, undefined, 2)
    expect(k.positions).toEqual([0, 25, 50]) // 2 trechos de 1 + espera de 2 = total 4
    expect(k.holds).toBe(true)
  })

  it('peso zero, negativo ou lixo vira o mínimo (ou 1, se não for número), nunca dois quadros no mesmo instante', () => {
    const p = keyframePositions(3, [{ weight: 0 }, { weight: -5 }, { weight: 1 }]).positions
    expect(p[1]).toBeGreaterThan(0)
    expect(p[2]).toBe(100)
    expect(p[2] - p[1]).toBeGreaterThan(0)
    expect(keyframePositions(3, [{ weight: Number.NaN }, { weight: 1 }, { weight: 1 }]).positions).toEqual([0, 50, 100])
    expect(MIN_WEIGHT).toBeGreaterThan(0)
  })

  it('espera inválida é ignorada', () => {
    expect(keyframePositions(2, undefined, Number.NaN).holds).toBe(false)
    expect(keyframePositions(2, undefined, -3).holds).toBe(false)
  })

  it('zero e um quadro não quebram', () => {
    expect(keyframePositions(0).positions).toEqual([])
    expect(keyframePositions(1).positions).toEqual([0])
  })
})

describe('parseEasing', () => {
  it('aceita os nomes do CSS', () => {
    for (const e of ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end']) expect(parseEasing(e)).toBe(e)
    expect(parseEasing('  EASE-OUT ')).toBe('ease-out')
  })

  it('normaliza cubic-bezier', () => {
    expect(parseEasing('cubic-bezier(0.4,0,0.2,1)')).toBe('cubic-bezier(0.4, 0, 0.2, 1)')
    expect(parseEasing('cubic-bezier( .25 , 0.1 , .25 , 1.00 )')).toBe('cubic-bezier(0.25, 0.1, 0.25, 1)')
    expect(parseEasing('cubic-bezier(0.5, -0.5, 0.5, 1.5)')).toBe('cubic-bezier(0.5, -0.5, 0.5, 1.5)')
  })

  it('recusa x fora de 0 a 1 e y absurdo', () => {
    expect(parseEasing('cubic-bezier(1.2, 0, 0.5, 1)')).toBeNull()
    expect(parseEasing('cubic-bezier(0.5, 0, -0.1, 1)')).toBeNull()
    expect(parseEasing('cubic-bezier(0.5, 99, 0.5, 1)')).toBeNull()
  })

  it('aceita steps', () => {
    expect(parseEasing('steps(4)')).toBe('steps(4)')
    expect(parseEasing('steps( 4 , jump-end )')).toBe('steps(4, jump-end)')
    expect(parseEasing('steps(0)')).toBeNull()
    expect(parseEasing('steps(5000)')).toBeNull()
  })

  it('não deixa nada além da gramática passar para dentro do CSS', () => {
    for (const bad of ['ease; } body { display:none', 'ease-out}', 'url(http://evil.test)', 'cubic-bezier(0,0,1,1); x:y', 'var(--x)', 'linear /* x */', '', 'ease ease']) {
      expect(parseEasing(bad), bad).toBeNull()
    }
  })
})
