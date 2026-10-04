import { fmt } from './numbers.ts'

/**
 * O atributo `transform` do SVG, lido à mão. O navegador tem `transform.baseVal`, mas o
 * core não toca em DOM (e nem jsdom nem happy-dom o implementam). O e2e compara este
 * parser com o do navegador nos três motores.
 */
export type TransformOp =
  | { type: 'matrix'; v: [number, number, number, number, number, number] }
  | { type: 'translate'; x: number; y: number }
  | { type: 'scale'; x: number; y: number }
  | { type: 'rotate'; a: number; cx: number; cy: number }
  | { type: 'skewX'; a: number }
  | { type: 'skewY'; a: number }

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/

/**
 * Lê `translate(10 20) rotate(30,5,5)`. Devolve `null` se algo não for válido: uma
 * transformação pela metade é pior que nenhuma.
 */
export function parseTransform(text: string): TransformOp[] | null {
  const source = text.trim()
  if (source === '') return []

  const ops: TransformOp[] = []
  const call = /\s*,?\s*([A-Za-z]+)\s*\(([^)]*)\)/y
  let pos = 0

  while (pos < source.length) {
    call.lastIndex = pos
    const m = call.exec(source)
    if (!m) return null
    pos = call.lastIndex

    const parts = m[2].trim() === '' ? [] : m[2].trim().split(/[\s,]+/)
    if (!parts.every((p) => NUMBER.test(p))) return null
    const n = parts.map(Number)

    switch (m[1]) {
      case 'matrix':
        if (n.length !== 6) return null
        ops.push({ type: 'matrix', v: [n[0], n[1], n[2], n[3], n[4], n[5]] })
        break
      case 'translate':
        if (n.length !== 1 && n.length !== 2) return null
        ops.push({ type: 'translate', x: n[0], y: n[1] ?? 0 })
        break
      case 'scale':
        if (n.length !== 1 && n.length !== 2) return null
        ops.push({ type: 'scale', x: n[0], y: n[1] ?? n[0] })
        break
      case 'rotate':
        if (n.length !== 1 && n.length !== 3) return null
        ops.push({ type: 'rotate', a: n[0], cx: n[1] ?? 0, cy: n[2] ?? 0 })
        break
      case 'skewX':
      case 'skewY':
        if (n.length !== 1) return null
        ops.push({ type: m[1], a: n[0] })
        break
      default:
        return null
    }
  }

  return ops
}

type Matrix = [number, number, number, number, number, number]

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ]
}

const rad = (deg: number) => (deg * Math.PI) / 180

function opMatrix(op: TransformOp): Matrix {
  switch (op.type) {
    case 'matrix':
      return op.v
    case 'translate':
      return [1, 0, 0, 1, op.x, op.y]
    case 'scale':
      return [op.x, 0, 0, op.y, 0, 0]
    case 'rotate': {
      const c = Math.cos(rad(op.a))
      const s = Math.sin(rad(op.a))
      const r: Matrix = [c, s, -s, c, 0, 0]
      if (op.cx === 0 && op.cy === 0) return r
      return multiply(multiply([1, 0, 0, 1, op.cx, op.cy], r), [1, 0, 0, 1, -op.cx, -op.cy])
    }
    case 'skewX':
      return [1, 0, Math.tan(rad(op.a)), 1, 0, 0]
    case 'skewY':
      return [1, Math.tan(rad(op.a)), 0, 1, 0, 0]
  }
}

/** Todas as operações numa matriz só, na ordem em que aparecem (a última age primeiro no ponto). */
export function toMatrix(ops: TransformOp[]): Matrix {
  return ops.reduce<Matrix>((acc, op) => multiply(acc, opMatrix(op)), [1, 0, 0, 1, 0, 0])
}

/** Uma função de transform do CSS, com o tipo separado para comparar "formas". */
export interface CssFn {
  name: 'translate' | 'scale' | 'rotate' | 'skewX' | 'skewY' | 'matrix'
  text: string
}

/**
 * As operações como funções de CSS. `rotate(a, cx, cy)` não existe em CSS, então vira
 * `translate(cx, cy) rotate(a) translate(-cx, -cy)`, com `transform-origin: 0 0`.
 */
export function toCssFunctions(ops: TransformOp[]): CssFn[] {
  const out: CssFn[] = []
  for (const op of ops) {
    switch (op.type) {
      case 'matrix':
        out.push({ name: 'matrix', text: `matrix(${op.v.map(fmt).join(', ')})` })
        break
      case 'translate':
        out.push({ name: 'translate', text: `translate(${fmt(op.x)}px, ${fmt(op.y)}px)` })
        break
      case 'scale':
        out.push({ name: 'scale', text: `scale(${fmt(op.x)}, ${fmt(op.y)})` })
        break
      case 'rotate':
        if (op.cx !== 0 || op.cy !== 0) {
          out.push({ name: 'translate', text: `translate(${fmt(op.cx)}px, ${fmt(op.cy)}px)` })
          out.push({ name: 'rotate', text: `rotate(${fmt(op.a)}deg)` })
          out.push({ name: 'translate', text: `translate(${fmt(-op.cx)}px, ${fmt(-op.cy)}px)` })
        } else {
          out.push({ name: 'rotate', text: `rotate(${fmt(op.a)}deg)` })
        }
        break
      case 'skewX':
        out.push({ name: 'skewX', text: `skewX(${fmt(op.a)}deg)` })
        break
      case 'skewY':
        out.push({ name: 'skewY', text: `skewY(${fmt(op.a)}deg)` })
        break
    }
  }
  return out
}

/** A matriz como `matrix()` de CSS, para quando as formas entre os quadros não combinam. */
export function matrixCss(ops: TransformOp[]): string {
  return `matrix(${toMatrix(ops).map(fmt).join(', ')})`
}
