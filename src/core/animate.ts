import { buildCss, type ElementPlan } from './css.ts'
import { hash } from './css-util.ts'
import { parseEasing } from './easing.ts'
import { withFlipbookCopies } from './flipbook.ts'
import { planPath, type PathPlan } from './paths.ts'
import { withPositionIds } from './positions.ts'
import { serialize } from './serialize.ts'
import { keyframePositions } from './time.ts'
import { buildTracks } from './tracks.ts'
import { defaultOptions, trackKey, type AnimationOptions, type AnimationResult, type Frame, type SvgNode, type Track, type Warning } from './types.ts'

/** Acima disto o arquivo pesa o bastante para valer um aviso. */
const SIZE_WARNING_BYTES = 200 * 1024

/** Um elemento do flipbook vira uma cópia por passo: passar de tantas deixa o arquivo e o navegador pesados. */
const MAX_COPIES = 300

/** O SVG como texto, com o CSS recuado para ler bem no editor (o texto do elemento sai como está). */
const indented = (css: string, compact: boolean) => (compact ? `\n${css}\n` : `\n${css.split('\n').map((l) => (l === '' ? l : `    ${l}`)).join('\n')}\n  `)

/**
 * Quadros em, SVG animado fora. O primeiro quadro é a base: o resultado é ele, com a
 * classe do projeto na raiz e um `<style>` dentro. Sem JavaScript, sem estado global.
 */
export function buildAnimation(input: Frame[], partial: Partial<AnimationOptions> = {}): AnimationResult {
  const options = { ...defaultOptions, ...partial }
  const extra: Warning[] = []
  const bytesOf = (text: string) => new TextEncoder().encode(text).length

  let frames = input
  if (options.matchByPosition && input.length >= 2) {
    const positioned = withPositionIds(input)
    frames = positioned.frames
    if (positioned.assigned > 0) {
      extra.push({ code: 'position-matched', message: `${positioned.assigned} elemento${positioned.assigned > 1 ? 's' : ''} sem id casado${positioned.assigned > 1 ? 's' : ''} pela posição na árvore; confira se o desenho tem a mesma estrutura em todos os quadros` })
    }
  }

  if (frames.length < 2) {
    const warning: Warning = { code: 'too-few-frames', message: 'preciso de pelo menos 2 quadros para animar' }
    const svg = frames[0] ? serialize(frames[0].root) : ''
    return { svg, css: '', tracks: [], warnings: [warning], bytes: bytesOf(svg) }
  }

  const className = `svganim-${hash(frames.map((f) => serialize(f.root)).join('\n'))}`
  const { tracks, warnings } = buildTracks(frames)

  const easings = frames.map((_, i) => {
    const raw = options.frames?.[i]?.easing
    if (raw === undefined || raw === '') return undefined
    const easing = parseEasing(raw)
    if (easing === null) extra.push({ code: 'invalid-easing', frame: i, message: `quadro ${i + 1}: easing inválido (${raw.slice(0, 40)}); usando o padrão` })
    return easing ?? undefined
  })

  const off = new Set(options.disabled)
  const enabled = tracks.filter((t) => !off.has(trackKey(t)))

  // ── O `d`: passos intermediários e flipbook ────────────────────────────────
  const { positions } = keyframePositions(frames.length, options.frames, options.hold)
  const globalEasing = parseEasing(options.timing) ?? 'ease'
  const easingOf = (frame: number) => easings[frame] ?? globalEasing
  const steps = Math.max(2, Math.round(options.morphSteps))
  const plans = new Map<string, ElementPlan>()
  const copies = new Map<string, PathPlan['samples']>()

  const byId = new Map<string, Track[]>()
  for (const t of enabled) byId.set(t.id, [...(byId.get(t.id) ?? []), t])

  for (const [id, list] of byId) {
    const d = list.find((t) => t.property === 'd')
    const plan: ElementPlan = { id, tracks: list, mode: options.pathMode, native: [] }
    plans.set(id, plan)
    if (!d) continue

    const native = planPath(d, positions, easingOf, steps, 'mismatched', options.morph)
    plan.native = native.samples.filter((s) => !s.key)
    if (native.morphed > 0) extra.push({ code: 'path-morphed', id, message: `"${id}": ${native.morphed} trecho${native.morphed > 1 ? 's' : ''} de path com estruturas diferentes ${native.morphed > 1 ? 'foram interpolados' : 'foi interpolado'} pelo app (a curva vira polígono fino)` })
    if (native.failed > 0 && options.pathMode === 'native') extra.push({ code: 'path-mismatch', id, message: `"${id}": ${native.failed} trecho${native.failed > 1 ? 's' : ''} de path com estruturas diferentes não ${native.failed > 1 ? 'puderam' : 'pôde'} ser interpolado${native.failed > 1 ? 's' : ''}; o navegador troca de forma de uma vez` })

    if (options.pathMode === 'native') continue

    const known = d.keys.filter((k) => k.value !== undefined).length
    const segments = Math.max(1, known - 1)
    // Cabem no máximo MAX_COPIES cópias por elemento: reduz os passos por trecho se preciso.
    const fit = Math.max(1, Math.floor((MAX_COPIES - known) / segments) + 1)
    const perSegment = Math.min(steps, fit)
    if (perSegment < steps) extra.push({ code: 'flipbook-clamped', id, message: `"${id}": o flipbook teria mais de ${MAX_COPIES} cópias; usei ${perSegment} passos por trecho` })

    const flip = planPath(d, positions, easingOf, perSegment, 'all', options.morph)
    if (flip.failed > 0) extra.push({ code: 'path-mismatch', id, message: `"${id}": ${flip.failed} trecho${flip.failed > 1 ? 's' : ''} de path não ${flip.failed > 1 ? 'puderam' : 'pôde'} ser interpolado${flip.failed > 1 ? 's' : ''}; no flipbook a forma troca de uma vez` })

    // O flipbook só vale se o primeiro quadro tem `d`: o elemento original é o primeiro passo.
    if (d.keys[0].value === undefined || flip.samples.length < 2) continue
    plan.flip = flip.samples
    copies.set(id, flip.samples)
  }

  const { css, warnings: cssWarnings } = buildCss([...plans.values()], { frames: frames.length, className, options, easings })

  let base = frames[0].root
  if (copies.size > 0) base = withFlipbookCopies(base, copies)
  const root: SvgNode = {
    ...base,
    attrs: { ...base.attrs, class: [base.attrs.class, className].filter(Boolean).join(' ') },
    children: css === '' ? base.children : [...base.children, { tag: 'style', attrs: {}, children: [indented(css, options.compact)] }],
  }

  const svg = serialize(root)
  const bytes = bytesOf(svg)
  if (bytes > SIZE_WARNING_BYTES) extra.push({ code: 'large-output', message: `o SVG gerado tem ${(bytes / 1024).toFixed(0)} KB; para reduzir, use menos passos, o modo compacto ou o CSS nativo` })

  return { svg, css, tracks, warnings: [...extra, ...warnings, ...cssWarnings], bytes }
}
