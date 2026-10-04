import { describe, expect, it } from 'vitest'
import { progressToTime, resizeWeight, stepKeyframe } from './timeline.ts'

const s = { duration: 2, delay: 0.5, direction: 'normal' as const }

describe('progressToTime', () => {
  it('normal: atraso mais a fração da duração, em ms', () => {
    expect(progressToTime(0, s)).toBe(500)
    expect(progressToTime(0.5, s)).toBe(1500)
  })

  it('reverse e alternate-reverse leem o percurso de trás para a frente', () => {
    expect(progressToTime(0, { ...s, direction: 'reverse' })).toBe(500 + 2000)
    expect(progressToTime(0.25, { ...s, direction: 'reverse' })).toBe(500 + 1500)
    expect(progressToTime(0.25, { ...s, direction: 'alternate-reverse' })).toBe(500 + 1500)
    expect(progressToTime(0.25, { ...s, direction: 'alternate' })).toBe(500 + 500)
  })

  it('1 vira um fio antes do fim: 100% exato é o começo da iteração seguinte', () => {
    expect(progressToTime(1, s)).toBeLessThan(2500)
    expect(progressToTime(1, s)).toBeGreaterThan(2490)
    expect(progressToTime(-3, s)).toBe(500)
    expect(progressToTime(9, s)).toBe(progressToTime(1, s))
  })
})

describe('resizeWeight', () => {
  it('o bloco passa a ocupar a fração pedida quando os outros mantêm o peso', () => {
    // Três blocos de peso 1: o primeiro passa a 50% do tempo => peso 2 (2 de 4).
    const w = resizeWeight([1, 1, 1], 0, 0.5)
    expect(w).toBe(2)
    expect(w / (w + 2)).toBeCloseTo(0.5)
  })

  it('encolher também funciona', () => {
    const w = resizeWeight([1, 1, 1], 1, 0.1)
    expect(w).toBeCloseTo(0.22, 2) // 0.22 de (0.22 + 2) = ~10%
  })

  it('não deixa o bloco sumir nem engolir tudo', () => {
    expect(resizeWeight([1, 1], 0, 0)).toBeGreaterThan(0)
    expect(resizeWeight([1, 1], 0, 5)).toBeLessThan(25)
  })

  it('a espera do fim (bloco com peso 0) também cresce a partir de nada', () => {
    expect(resizeWeight([1, 1, 0], 2, 0.2)).toBe(0.5)
  })
})

describe('stepKeyframe', () => {
  const pos = [0, 25, 50, 100]

  it('acha o quadro-chave seguinte e o anterior', () => {
    expect(stepKeyframe(pos, 0, 1)).toBe(25)
    expect(stepKeyframe(pos, 30, 1)).toBe(50)
    expect(stepKeyframe(pos, 30, -1)).toBe(25)
    expect(stepKeyframe(pos, 100, -1)).toBe(50)
  })

  it('em cima de um quadro, o próximo é o de depois dele, não ele mesmo', () => {
    expect(stepKeyframe(pos, 25, 1)).toBe(50)
    expect(stepKeyframe(pos, 25, -1)).toBe(0)
  })

  it('nas pontas não há para onde ir', () => {
    expect(stepKeyframe(pos, 100, 1)).toBeNull()
    expect(stepKeyframe(pos, 0, -1)).toBeNull()
    expect(stepKeyframe([], 10, 1)).toBeNull()
  })
})
