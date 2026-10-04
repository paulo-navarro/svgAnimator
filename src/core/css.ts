import { escapeIdent } from './css-util.ts'
import { copyId, slotKeyframes } from './flipbook.ts'
import { fmt } from './numbers.ts'
import type { PathSample } from './paths.ts'
import { keyframePositions } from './time.ts'
import type { AnimationOptions, PathMode, Track, Warning } from './types.ts'
import { cssValue, transformValues } from './values.ts'

/** Os valores já em CSS de uma faixa, um por quadro. */
function trackValues(track: Track): { values: (string | undefined)[]; asMatrix: boolean } {
  if (track.property === 'transform') return transformValues(track.keys.map((k) => k.value))
  return { values: track.keys.map((k) => (k.value === undefined ? undefined : cssValue(track.property, k.value))), asMatrix: false }
}

// Quatro casas bastam para um percentual: 33.3333%, não 33.333333%.
const percent = (p: number) => `${Math.round(p * 1e4) / 1e4}%`

/** Os elementos animados, já resolvidos: o que cada um usa para o `d`. */
export interface ElementPlan {
  id: string
  tracks: Track[]
  mode: PathMode
  /** Passos intermediários do `d` para o CSS nativo (só onde o navegador não interpola sozinho). */
  native: PathSample[]
  /** Os passos do flipbook, um por elemento (o primeiro é o original). Ausente se não usa flipbook. */
  flip?: PathSample[]
}

/** O `d` de um SVG com este teste: o WebKit ainda não o reconhece. */
const SUPPORTS_D = "(d: path('M 0 0'))"

interface Context {
  frames: number
  className: string
  options: AnimationOptions
  /** Easing validado do trecho que começa em cada quadro. */
  easings: (string | undefined)[]
}

/**
 * `@keyframes` e regras `animation` de cada elemento, com escopo na classe do projeto. Cada
 * quadro cai onde o peso dos trechos manda, e o easing de um trecho vai como
 * `animation-timing-function` no keyframe em que ele começa.
 *
 * O `d` pode sair de três jeitos (`ElementPlan.mode`): dentro dos keyframes do elemento (CSS
 * nativo, com passos intermediários onde a estrutura do path muda), como flipbook (uma cópia
 * do elemento por passo, alternadas por `visibility`) ou os dois, separados por `@supports`.
 */
export function buildCss(elements: ElementPlan[], ctx: Context): { css: string; warnings: Warning[] } {
  const { options, className } = ctx
  const warnings: Warning[] = []
  const { positions, holds } = keyframePositions(ctx.frames, options.frames, options.hold)

  const duration = `${fmt(options.duration)}s`
  const delay = `${fmt(options.delay)}s`
  const fill = options.fill === 'none' ? '' : ` ${options.fill}`
  const anim = (name: string, timing: string) => `${name} ${duration} ${timing} ${delay} ${options.iterationCount} ${options.direction}${fill}`

  const sel = (id: string) => `.${className} #${escapeIdent(id)}`
  const block = (selectors: string[], lines: string[]) => `${selectors.join(', ')} {\n${lines.map((l) => `  ${l}`).join('\n')}\n}`

  /** Um `@keyframes` com as faixas dadas e, opcionalmente, passos intermediários de `d`. */
  const keyframes = (name: string, tracks: Track[], steps: PathSample[], id: string): string => {
    const columns = tracks.map((track) => {
      const { values, asMatrix } = trackValues(track)
      if (asMatrix) warnings.push({ code: 'transform-as-matrix', id, message: `"${id}" mistura funções de transform entre os quadros; animado como matriz (o giro segue o menor caminho)` })
      return { property: track.property, values }
    })
    const declarations = (i: number) => columns.flatMap((c) => (c.values[i] === undefined ? [] : [`    ${c.property}: ${c.values[i]};`]))

    const blocks: { pos: number; lines: string[] }[] = []
    for (let i = 0; i < ctx.frames; i++) {
      const decls = declarations(i)
      if (decls.length === 0) continue
      // O easing de um trecho vale do keyframe em que ele começa até o seguinte. O último quadro não começa trecho.
      const easing = i < ctx.frames - 1 ? ctx.easings[i] : undefined
      blocks.push({ pos: positions[i], lines: [`  ${percent(positions[i])} {`, ...decls, ...(easing ? [`    animation-timing-function: ${easing};`] : []), '  }'] })
    }
    // Os passos do `d` seguem o tempo do easing do trecho; entre eles a interpolação é linear.
    for (const s of steps) blocks.push({ pos: s.pos, lines: [`  ${percent(s.pos)} {`, `    d: ${cssValue('d', s.d)};`, '    animation-timing-function: linear;', '  }'] })
    // A espera do fim: o último quadro repetido a 100%.
    const last = declarations(ctx.frames - 1)
    if (holds && last.length > 0) blocks.push({ pos: 100, lines: ['  100% {', ...last, '  }'] })

    blocks.sort((a, b) => a.pos - b.pos)
    return `@keyframes ${name} {\n${blocks.flatMap((b) => b.lines).join('\n')}\n}`
  }

  const out: string[] = []
  const animated: string[] = []
  let n = 0

  for (const el of elements) {
    const name = `${className}-${n++}`
    const flip = el.mode !== 'native' && el.flip && el.flip.length >= 2 ? el.flip : undefined
    const dTrack = el.tracks.find((t) => t.property === 'd')
    const others = el.tracks.filter((t) => t.property !== 'd')
    const main = flip ? others : el.tracks
    const ids = flip ? [el.id, ...flip.slice(1).map((_, k) => copyId(el.id, k + 1))] : [el.id]
    animated.push(...ids.map(sel))

    const parts: string[] = []
    const base: string[] = []
    if (main.some((t) => t.property === 'transform')) base.push('transform-box: view-box;', 'transform-origin: 0 0;')
    if (main.length > 0) base.push(`animation: ${anim(name, options.timing)};`)
    if (base.length > 0) parts.push(block(ids.map(sel), base))

    if (!flip) {
      if (main.length > 0) parts.push(keyframes(name, main, dTrack ? el.native : [], el.id))
    } else {
      const nativeName = `${name}-d`
      const flipName = (k: number) => `${name}-f${k}`
      const withMain = (extra: string) => `animation: ${[main.length > 0 ? anim(name, options.timing) : '', extra].filter(Boolean).join(', ')};`
      const flipRule = () => ids.map((id, k) => block([sel(id)], [withMain(anim(flipName(k), 'linear'))]))

      if (el.mode === 'flipbook') {
        parts.push(...flipRule())
      } else {
        // Um arquivo, dois caminhos: quem entende `d` usa o CSS nativo; o resto, o flipbook.
        parts.push(`@supports ${SUPPORTS_D} {\n${indent(block([sel(el.id)], [withMain(anim(nativeName, options.timing))]))}\n}`)
        parts.push(`@supports not ${SUPPORTS_D} {\n${indent(flipRule().join('\n\n'))}\n}`)
      }

      if (main.length > 0) parts.push(keyframes(name, main, [], el.id))
      if (el.mode === 'fallback' && dTrack) parts.push(keyframes(nativeName, [dTrack], el.native, el.id))
      flip.forEach((s, k) => parts.push(slotKeyframes(flipName(k), s.pos, k + 1 < flip.length ? flip[k + 1].pos : 100)))
    }

    out.push(parts.join('\n\n'))
  }

  if (options.reducedMotion && animated.length > 0) {
    out.push(`@media (prefers-reduced-motion: reduce) {\n${indent(block(animated, ['animation: none;']))}\n}`)
  }

  const css = out.join('\n\n')
  return { css: options.compact ? compact(css) : css, warnings }
}

const indent = (text: string) => text.split('\n').map((l) => (l === '' ? l : `  ${l}`)).join('\n')

/** O mesmo CSS numa linha, sem espaço que não faz falta. Nada aqui muda o significado. */
export function compact(css: string): string {
  return css
    .replace(/\s*([{};:,])\s*/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/;}/g, '}')
    .trim()
}
