import { fmt } from './numbers.ts'
import type { SvgNode } from './types.ts'
import { matrixCss, parseTransform, toCssFunctions, type CssFn, type TransformOp } from './transform.ts'

/** Propriedades de estilo animadas, na ordem em que saem nos keyframes. */
export const STYLE_PROPERTIES = [
  'opacity',
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-miterlimit',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-opacity',
  'stop-color',
] as const

/** Geometria: em SVG são atributos, em CSS são propriedades com unidade. */
export const GEOMETRY_PROPERTIES = ['x', 'y', 'cx', 'cy', 'rx', 'ry', 'r', 'width', 'height'] as const

/** A ordem de tudo que o core sabe animar. */
export const ANIMATABLE = ['d', ...STYLE_PROPERTIES, ...GEOMETRY_PROPERTIES, 'transform'] as const

const isStyleProperty = (p: string) => (STYLE_PROPERTIES as readonly string[]).includes(p)
const isGeometryProperty = (p: string) => (GEOMETRY_PROPERTIES as readonly string[]).includes(p)

/** `fill:red;stroke:url(data:x;y)` → `{ fill: 'red', ... }`. Separa por `;` fora de parênteses e aspas. */
export function parseStyleAttr(style: string): Record<string, string> {
  const out: Record<string, string> = {}
  let depth = 0
  let quote = ''
  let start = 0
  const flush = (end: number) => {
    const decl = style.slice(start, end)
    const colon = decl.indexOf(':')
    if (colon > 0) {
      const name = decl.slice(0, colon).trim().toLowerCase()
      const value = decl.slice(colon + 1).trim()
      if (name && value) out[name] = value
    }
    start = end + 1
  }
  for (let i = 0; i < style.length; i++) {
    const c = style[i]
    if (quote) {
      if (c === quote) quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (c === '(') depth++
    else if (c === ')') depth = Math.max(0, depth - 1)
    else if (c === ';' && depth === 0) flush(i)
  }
  flush(style.length)
  return out
}

/**
 * O valor de uma propriedade em um elemento, como o SVG o escreve. Estilo inline
 * ganha do atributo de apresentação, como no navegador. `undefined` é "o elemento não
 * diz nada", que não é o mesmo que "é o padrão". Só `transform` tem padrão conhecido:
 * ausente é `''`, a identidade.
 */
export function readProperty(node: SvgNode, property: string): string | undefined {
  if (property === 'transform') return node.attrs.transform ?? ''
  if (isStyleProperty(property)) {
    const inline = node.attrs.style ? parseStyleAttr(node.attrs.style)[property] : undefined
    return inline ?? node.attrs[property]
  }
  return node.attrs[property]
}

const clean = (v: string) => v.trim().replace(/\s+/g, ' ')

/** O valor de uma propriedade que não é `transform`, pronto para CSS. */
export function cssValue(property: string, raw: string): string {
  const v = clean(raw)
  if (property === 'd') return `path('${v.replaceAll("'", "\\'")}')`
  if (isGeometryProperty(property) && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(v)) return `${fmt(Number(v))}px`
  return v.startsWith('#') ? v.toLowerCase() : v
}

/** As funções de CSS de um `transform`, ou `null` se ele for inválido. Vazio vira `[]`. */
export function transformFunctions(raw: string): { ops: TransformOp[]; fns: CssFn[] } | null {
  const ops = parseTransform(raw)
  return ops ? { ops, fns: toCssFunctions(ops) } : null
}

/** Forma canônica de um valor, para dizer se dois quadros diferem de verdade. */
export function canonical(property: string, raw: string): string {
  if (property !== 'transform') return cssValue(property, raw)
  const t = transformFunctions(raw)
  if (!t) return `!${clean(raw)}`
  return t.fns.map((f) => f.text).join(' ') || 'none'
}

/**
 * Os valores de `transform` de uma track, um por quadro. Se todos os quadros usam as
 * mesmas funções na mesma ordem, saem como funções (o giro de 0 a 360 dá uma volta).
 * Se não combinam, todos saem como `matrix()`, e o navegador segue o menor caminho.
 */
export function transformValues(raws: (string | undefined)[]): { values: (string | undefined)[]; asMatrix: boolean } {
  const parsed = raws.map((r) => (r === undefined ? undefined : transformFunctions(r)))
  const shapes = new Set(parsed.map((p) => (p && p.fns.length > 0 ? p.fns.map((f) => f.name).join(' ') : undefined)).filter((s) => s !== undefined))
  const asMatrix = shapes.size > 1

  const values = parsed.map((p) => {
    if (p === undefined) return undefined
    if (p === null) return undefined
    if (p.fns.length === 0) return 'none'
    return asMatrix ? matrixCss(p.ops) : p.fns.map((f) => f.text).join(' ')
  })
  return { values, asMatrix }
}

/**
 * A sequência de comandos de um `d`, para saber se dois paths interpolam. Ignora
 * maiúscula e minúscula: Chromium e Firefox interpolam `M L L Z` com `m l l z`
 * (medido em `roadmap/compat.md`).
 */
export function pathShape(d: string): string {
  return d.replace(/[^a-zA-Z]/g, '').toUpperCase()
}
