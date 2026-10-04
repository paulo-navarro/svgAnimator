import { describe, expect, it } from 'vitest'
import { parseTransform, toCssFunctions, toMatrix } from './transform.ts'

const css = (t: string) => toCssFunctions(parseTransform(t)!).map((f) => f.text).join(' ')

describe('parseTransform', () => {
  it('lê vírgulas, espaços e a mistura dos dois', () => {
    expect(css('translate(10,20)')).toBe('translate(10px, 20px)')
    expect(css('translate(10 20)')).toBe('translate(10px, 20px)')
    expect(css('translate( 10 , 20 )')).toBe('translate(10px, 20px)')
  })

  it('rotate com espaço no lugar de vírgula funciona (bug 5 do código de 2021)', () => {
    expect(css('rotate(30 10 20)')).toBe(css('rotate(30,10,20)'))
    expect(css('rotate(30 10 20)')).toBe('translate(10px, 20px) rotate(30deg) translate(-10px, -20px)')
  })

  it('mantém a ordem das funções e aceita scale e skew (o de 2021 fixava a ordem e não tinha os dois)', () => {
    expect(css('scale(2) translate(5) skewX(10)')).toBe('scale(2, 2) translate(5px, 0px) skewX(10deg)')
    expect(css('skewY(-5) rotate(90)')).toBe('skewY(-5deg) rotate(90deg)')
  })

  it('aceita expoente, sinal e número sem zero à esquerda', () => {
    expect(css('translate(1e2,-.5)')).toBe('translate(100px, -0.5px)')
  })

  it('vazio é a identidade; inválido é null, nunca uma transformação pela metade', () => {
    expect(parseTransform('')).toEqual([])
    expect(parseTransform('   ')).toEqual([])
    expect(parseTransform('rotate(1,2)')).toBeNull()
    expect(parseTransform('translate(a)')).toBeNull()
    expect(parseTransform('spin(3)')).toBeNull()
    expect(parseTransform('translate(1) lixo')).toBeNull()
    expect(parseTransform('matrix(1,2,3)')).toBeNull()
  })

  it('separa funções coladas ou com vírgula entre elas', () => {
    expect(parseTransform('translate(1)scale(2)')).toHaveLength(2)
    expect(parseTransform('translate(1),scale(2)')).toHaveLength(2)
  })
})

describe('toMatrix', () => {
  const near = (m: number[], e: number[]) => m.forEach((v, i) => expect(v).toBeCloseTo(e[i], 9))

  it('compõe na ordem em que as funções aparecem', () => {
    near(toMatrix(parseTransform('translate(10,20) scale(2)')!), [2, 0, 0, 2, 10, 20])
    near(toMatrix(parseTransform('scale(2) translate(10,20)')!), [2, 0, 0, 2, 20, 40])
  })

  it('rotate(90) leva o eixo x para o y', () => {
    near(toMatrix(parseTransform('rotate(90)')!), [0, 1, -1, 0, 0, 0])
  })

  it('rotate com centro deixa o centro no lugar', () => {
    const [a, b, c, d, e, f] = toMatrix(parseTransform('rotate(37,10,20)')!)
    expect(a * 10 + c * 20 + e).toBeCloseTo(10, 9)
    expect(b * 10 + d * 20 + f).toBeCloseTo(20, 9)
  })

  it('a forma em funções de CSS dá a mesma matriz que rotate(a,cx,cy)', () => {
    const viaCss = toMatrix(parseTransform('translate(10,20) rotate(37) translate(-10,-20)')!)
    near(toMatrix(parseTransform('rotate(37,10,20)')!), viaCss)
  })

  it('skewX e skewY', () => {
    near(toMatrix(parseTransform('skewX(45)')!), [1, 0, 1, 1, 0, 0])
    near(toMatrix(parseTransform('skewY(45)')!), [1, 1, 0, 1, 0, 0])
  })
})
