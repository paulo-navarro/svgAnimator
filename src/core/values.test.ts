import { describe, expect, it } from 'vitest'
import { escapeIdent, hash } from './css-util.ts'
import type { SvgNode } from './types.ts'
import { canonical, cssValue, parseStyleAttr, pathShape, readProperty, transformValues } from './values.ts'

const node = (attrs: Record<string, string>): SvgNode => ({ tag: 'rect', attrs, children: [] })

describe('parseStyleAttr', () => {
  it('lê declarações do jeito que o Inkscape escreve', () => {
    expect(parseStyleAttr('fill:#ff0000;stroke:none;stroke-width:0.26458332')).toEqual({ fill: '#ff0000', stroke: 'none', 'stroke-width': '0.26458332' })
  })

  it('não quebra em `;` dentro de url() nem de aspas', () => {
    expect(parseStyleAttr('fill:url(data:image/png;base64,AAA);opacity:1')).toEqual({ fill: 'url(data:image/png;base64,AAA)', opacity: '1' })
    expect(parseStyleAttr(`font-family:'A;B';opacity:1`)).toEqual({ 'font-family': `'A;B'`, opacity: '1' })
  })

  it('ignora lixo e espaço sobrando', () => {
    expect(parseStyleAttr(' fill : red ;; ;stroke')).toEqual({ fill: 'red' })
  })
})

describe('readProperty', () => {
  it('estilo inline ganha do atributo de apresentação', () => {
    expect(readProperty(node({ fill: 'blue', style: 'fill:red' }), 'fill')).toBe('red')
    expect(readProperty(node({ fill: 'blue' }), 'fill')).toBe('blue')
  })

  it('ausente é undefined, menos transform, que é a identidade', () => {
    expect(readProperty(node({}), 'fill')).toBeUndefined()
    expect(readProperty(node({}), 'cx')).toBeUndefined()
    expect(readProperty(node({}), 'transform')).toBe('')
  })

  it('geometria vem só do atributo', () => {
    expect(readProperty(node({ cx: '5', style: 'cx:9' }), 'cx')).toBe('5')
  })
})

describe('cssValue', () => {
  it('geometria sem unidade ganha px, como a especificação pede (o Chromium tolera a falta)', () => {
    expect(cssValue('cx', '10')).toBe('10px')
    expect(cssValue('x', '-3.50')).toBe('-3.5px')
    expect(cssValue('rx', '2%')).toBe('2%')
  })

  it('mantém `none` (o de 2021 descartava, e o fill:none sumia dos keyframes)', () => {
    expect(cssValue('fill', 'none')).toBe('none')
  })

  it('normaliza cor hexadecimal e espaço', () => {
    expect(cssValue('fill', '#FF00aa')).toBe('#ff00aa')
    expect(cssValue('stroke-dasharray', '1,  2\n 3')).toBe('1, 2 3')
  })

  it('d vira path() em uma linha só', () => {
    expect(cssValue('d', 'M 0 0\n   L 10 10  Z')).toBe("path('M 0 0 L 10 10 Z')")
  })
})

describe('canonical', () => {
  it('formas diferentes do mesmo transform são iguais', () => {
    expect(canonical('transform', 'rotate(30 10 20)')).toBe(canonical('transform', 'rotate(30,10,20)'))
  })

  it('sem transform é none, e rotate(360) não é none (dá uma volta)', () => {
    expect(canonical('transform', '')).toBe('none')
    expect(canonical('transform', 'rotate(360)')).not.toBe('none')
  })
})

describe('transformValues', () => {
  it('mesmas funções nos quadros: saem como funções', () => {
    const { values, asMatrix } = transformValues(['rotate(0)', 'rotate(360)'])
    expect(asMatrix).toBe(false)
    expect(values).toEqual(['rotate(0deg)', 'rotate(360deg)'])
  })

  it('quadro sem transform vira none e não força matriz', () => {
    const { values, asMatrix } = transformValues(['translate(0,0)', '', 'translate(60,0)'])
    expect(asMatrix).toBe(false)
    expect(values).toEqual(['translate(0px, 0px)', 'none', 'translate(60px, 0px)'])
  })

  it('funções diferentes: todos os quadros saem como matriz', () => {
    const { values, asMatrix } = transformValues(['translate(10,0)', 'rotate(90)'])
    expect(asMatrix).toBe(true)
    expect(values).toEqual(['matrix(1, 0, 0, 1, 10, 0)', 'matrix(0, 1, -1, 0, 0, 0)'])
  })

  it('elemento que não existe no quadro fica undefined, sem virar none', () => {
    expect(transformValues(['scale(2)', undefined]).values).toEqual(['scale(2, 2)', undefined])
  })
})

describe('pathShape', () => {
  it('só a sequência de comandos, sem distinguir relativo de absoluto', () => {
    expect(pathShape('M 10 10 L 90 10 L 50 90 Z')).toBe('MLLZ')
    expect(pathShape('M10,10l5,5z')).toBe('MLZ')
  })
})

describe('css-util', () => {
  it('escapeIdent segue o CSSOM', () => {
    expect(escapeIdent('path881')).toBe('path881')
    expect(escapeIdent('layer-1_a')).toBe('layer-1_a')
    expect(escapeIdent('1abc')).toBe('\\31 abc')
    expect(escapeIdent('a:b.c')).toBe('a\\:b\\.c')
    expect(escapeIdent('-')).toBe('\\-')
    expect(escapeIdent('-1a')).toBe('-\\31 a')
  })

  it('hash é estável e muda com a entrada', () => {
    expect(hash('abc')).toBe(hash('abc'))
    expect(hash('abc')).not.toBe(hash('abd'))
    expect(hash('abc')).toMatch(/^[0-9a-f]{8}$/)
  })
})
