import DOMPurify from 'dompurify'
import type { Frame, SvgNode, Warning } from './types.ts'
import { parseStyleAttr } from './values.ts'

const SVG_NS = 'http://www.w3.org/2000/svg'

/** Elementos cujo texto interessa. Nos outros, espaço entre tags é só formatação. */
const TEXT_ELEMENTS = new Set(['title', 'desc', 'text', 'tspan', 'textPath'])

/** O que o Inkscape e afins acrescentam e que não tem lugar na saída, nem vale aviso. */
const EDITOR_NOISE = /^(inkscape|sodipodi|rdf|cc|dc|xmlns)(:|$)/i

/** Atributos que podem apontar para fora do arquivo com `url(...)`. */
const URL_ATTRIBUTES = ['style', 'fill', 'stroke', 'filter', 'clip-path', 'mask', 'marker-start', 'marker-mid', 'marker-end']

const hasExternalUrl = (value: string) => /url\(\s*['"]?\s*(?!#)/i.test(value)

/** Só referências dentro do próprio arquivo, ou imagem embutida em base64. */
const isSafeHref = (value: string) => /^\s*#/.test(value) || /^\s*data:image\/(png|jpe?g|gif|webp);base64,/i.test(value)

export class FrameParseError extends Error {}

export interface ParsedFrame {
  frame: Frame
  warnings: Warning[]
}

let purifier: ReturnType<typeof DOMPurify> | undefined

function getPurifier() {
  if (purifier) return purifier
  const instance = DOMPurify(globalThis as unknown as Window & typeof globalThis)
  if (!instance.isSupported) throw new FrameParseError('este ambiente não tem DOM para ler SVG')

  instance.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName === 'href' || data.attrName === 'xlink:href') {
      if (!isSafeHref(data.attrValue)) data.keepAttr = false
    } else if (URL_ATTRIBUTES.includes(data.attrName) && hasExternalUrl(data.attrValue)) {
      data.keepAttr = false
    }
  })
  purifier = instance
  return instance
}

/** O que o sanitizador tirou, sem o que é só ruído de editor. Um item por nome, com a contagem. */
function summarizeRemoved(removed: unknown[]): string[] {
  const counts = new Map<string, number>()
  for (const item of removed) {
    const r = item as { element?: Node; attribute?: Attr }
    let label: string | undefined
    if (r.element) {
      const el = r.element as Element
      if (el.namespaceURI !== SVG_NS && el.nodeType === 1) continue
      label = `<${el.nodeName.toLowerCase()}>`
    } else if (r.attribute) {
      label = r.attribute.name
    }
    if (!label || EDITOR_NOISE.test(label.replace(/^</, ''))) continue
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts].map(([label, n]) => (n > 1 ? `${label} ×${n}` : label))
}

function toNode(el: Element): SvgNode {
  const attrs: Record<string, string> = {}
  for (const a of Array.from(el.attributes)) {
    if (EDITOR_NOISE.test(a.name)) continue
    attrs[a.name] = a.value
  }

  const children: (SvgNode | string)[] = []
  const keepText = TEXT_ELEMENTS.has(el.localName)
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === 1) {
      const c = child as Element
      if (c.namespaceURI === SVG_NS && c.localName !== 'metadata') children.push(toNode(c))
    } else if (child.nodeType === 3 && keepText && child.textContent) {
      children.push(child.textContent)
    }
  }

  return { tag: el.localName, attrs, children }
}

/**
 * Lê um SVG como documento próprio: nada disto toca na página. Erro de XML e arquivo
 * que não é SVG viram `FrameParseError` com o nome do arquivo. O que o sanitizador
 * tira vira aviso, não erro. O aviso identifica o quadro pelo nome, não pela posição,
 * porque a posição muda quando o usuário reordena.
 */
export function parseFrame(text: string, name: string): ParsedFrame {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')

  const problem = doc.getElementsByTagName('parsererror')[0]
  if (problem) {
    const detail = (problem.textContent ?? '').trim().split('\n').find((l) => l.trim() !== '') ?? 'erro de leitura'
    throw new FrameParseError(`${name}: XML inválido (${detail.trim()})`)
  }

  const root = doc.documentElement
  if (!root || root.localName !== 'svg' || root.namespaceURI !== SVG_NS) {
    throw new FrameParseError(`${name}: não é um SVG (a raiz precisa ser <svg xmlns="${SVG_NS}">)`)
  }

  const purify = getPurifier()
  const body = purify.sanitize(root, {
    USE_PROFILES: { svg: true, svgFilters: true },
    // `<style>` fica de fora: classes não são lidas, e CSS de fora do core não entra na saída.
    FORBID_TAGS: ['style', 'script', 'foreignObject'],
    // O DOMPurify tira `<use>` por padrão, mas o Inkscape o usa em clones. É seguro aqui porque
    // o hook abaixo só deixa `href` apontar para `#fragmento` do próprio arquivo.
    ADD_TAGS: ['use'],
    RETURN_DOM: true,
  }) as unknown as HTMLElement
  const removed = purify.removed
  const cleaned = body.firstElementChild

  if (!cleaned || cleaned.localName !== 'svg') {
    throw new FrameParseError(`${name}: nada sobrou do SVG depois da limpeza`)
  }

  const warnings: Warning[] = []
  const labels = summarizeRemoved(removed)
  const hadStyle = labels.some((l) => l.startsWith('<style>'))
  const others = labels.filter((l) => !l.startsWith('<style>'))

  if (others.length > 0) {
    warnings.push({ code: 'sanitized', message: `${name}: removido por segurança: ${others.join(', ')}` })
  }
  if (hadStyle) {
    warnings.push({
      code: 'stylesheet-removed',
      message: `${name}: <style> ignorado; estilos por classe não são lidos. Exporte com os estilos no próprio elemento`,
    })
  }

  return { frame: { name, root: toNode(cleaned) }, warnings }
}

export type FrameResult = { ok: true; name: string; frame: Frame; warnings: Warning[] } | { ok: false; name: string; error: string }

/** Lê vários quadros. Um arquivo ruim vira um item `ok: false`, e os outros seguem. */
export function parseFrames(inputs: { name: string; text: string }[]): FrameResult[] {
  return inputs.map(({ name, text }) => {
    try {
      return { ok: true, name, ...parseFrame(text, name) }
    } catch (e) {
      if (e instanceof FrameParseError) return { ok: false, name, error: e.message }
      throw e
    }
  })
}

/** Qualquer coisa com `name` e `text()`: `File`, ou um teste. */
export interface TextSource {
  name: string
  text(): Promise<string>
}

/**
 * Lê os arquivos na ordem em que foram dados. Cada leitura termina quando quiser, mas o
 * resultado sai na ordem da lista (o código de 2021 usava a ordem de término, bug 1).
 */
export async function readTexts(files: TextSource[]): Promise<{ name: string; text: string }[]> {
  return Promise.all(files.map(async (f) => ({ name: f.name, text: await f.text() })))
}
