import { parseFrame, parseEasing, serialize, FrameParseError, MIN_WEIGHT, type Direction, type FillMode, type PathMode, type Warning } from '../core/index.ts'
import { defaultSettings, DEFAULT_NAME, nextId, type FrameItem, type Project, type Settings } from './project.ts'

/**
 * O arquivo do projeto (`.svganim.json`): tudo o que é preciso para abrir em outra máquina,
 * sem servidor. É um contrato: depois de publicado, mudar o formato exige uma migração em
 * `MIGRATIONS` e um arquivo da versão anterior em `__fixtures__/`.
 */
export const FORMAT = 'svganim'
export const VERSION = 1
export const FILE_EXTENSION = '.svganim.json'

/** Limites de um arquivo que veio de fora: ele é entrada não confiável. */
const MAX_FRAMES = 300
const MAX_SVG_BYTES = 10 * 1024 * 1024
const MAX_TRACKS = 2000

interface FileV1 {
  format: typeof FORMAT
  version: 1
  name: string
  savedAt: string
  settings: Settings
  frames: { name: string; svg: string; weight: number; easing?: string }[]
}

export function exportProject(project: Project, now: Date = new Date()): string {
  const file: FileV1 = {
    format: FORMAT,
    version: VERSION,
    name: project.name,
    savedAt: now.toISOString(),
    settings: project.settings,
    frames: project.frames.map((f) => ({
      name: f.name,
      // O que guardo é o SVG já limpo. Ao abrir, passa pelo sanitizador de novo: o arquivo pode ter sido editado à mão.
      svg: serialize(f.frame.root),
      weight: f.weight,
      ...(f.easing ? { easing: f.easing } : {}),
    })),
  }
  return JSON.stringify(file, null, 2)
}

/** De cada versão para a seguinte. Vazio enquanto só existe a 1. */
export type Migrations = Record<number, (data: Record<string, unknown>) => Record<string, unknown>>
export const MIGRATIONS: Migrations = {}

/** `target` só muda nos testes, para exercitar a cadeia antes de existir uma versão 2 de verdade. */
export function migrate(data: Record<string, unknown>, table: Migrations = MIGRATIONS, target: number = VERSION): Record<string, unknown> | string {
  let current = data
  let version = Number(current.version)
  if (!Number.isInteger(version) || version < 1) return 'o arquivo não diz a versão do formato'
  if (version > target) return `o arquivo é de uma versão mais nova do formato (v${version}); este app entende até a v${target}`
  while (version < target) {
    const step = table[version]
    if (!step) return `não sei abrir arquivos da versão ${version} do formato`
    current = { ...step(current), version: version + 1 }
    version++
  }
  return current
}

export type ImportResult = { ok: true; project: Project; warnings: Warning[]; skipped: string[] } | { ok: false; error: string }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const number = (v: unknown, fallback: number, min: number, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback)
const oneOf = <T extends string>(v: unknown, options: readonly T[], fallback: T): T => (options.includes(v as T) ? (v as T) : fallback)

const DIRECTIONS: readonly Direction[] = ['normal', 'reverse', 'alternate', 'alternate-reverse']
const FILLS: readonly FillMode[] = ['none', 'forwards', 'backwards', 'both']
const PATH_MODES: readonly PathMode[] = ['native', 'flipbook', 'fallback']

function readSettings(raw: unknown): Settings {
  const s = isObject(raw) ? raw : {}
  const d = defaultSettings
  const tracks = Array.isArray(s.disabledTracks) ? s.disabledTracks.filter((t): t is string => typeof t === 'string' && t.length <= 200).slice(0, MAX_TRACKS) : d.disabledTracks
  return {
    duration: number(s.duration, d.duration, 0.1, 3600),
    delay: number(s.delay, d.delay, 0, 3600),
    infinite: typeof s.infinite === 'boolean' ? s.infinite : d.infinite,
    iterations: Math.round(number(s.iterations, d.iterations, 1, 1000)),
    direction: oneOf(s.direction, DIRECTIONS, d.direction),
    fill: oneOf(s.fill, FILLS, d.fill),
    hold: number(s.hold, d.hold, 0, 1000),
    matchByPosition: typeof s.matchByPosition === 'boolean' ? s.matchByPosition : d.matchByPosition,
    disabledTracks: tracks,
    // Campos acrescentados depois da v1: o arquivo antigo não os tem e cai nos padrões, então não pedem migração.
    pathMode: oneOf(s.pathMode, PATH_MODES, d.pathMode),
    morph: typeof s.morph === 'boolean' ? s.morph : d.morph,
    morphSteps: Math.round(number(s.morphSteps, d.morphSteps, 2, 100)),
    reducedMotion: typeof s.reducedMotion === 'boolean' ? s.reducedMotion : d.reducedMotion,
    compact: typeof s.compact === 'boolean' ? s.compact : d.compact,
  }
}

export function importProject(text: string): ImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'o arquivo não é um JSON válido' }
  }
  if (!isObject(parsed) || parsed.format !== FORMAT) return { ok: false, error: 'não é um projeto do svgAnimator (falta "format": "svganim")' }

  const migrated = migrate(parsed)
  if (typeof migrated === 'string') return { ok: false, error: migrated }

  const list = migrated.frames
  if (!Array.isArray(list)) return { ok: false, error: 'o projeto não tem a lista de quadros' }
  if (list.length > MAX_FRAMES) return { ok: false, error: `quadros demais (${list.length}; o limite é ${MAX_FRAMES})` }

  const frames: FrameItem[] = []
  const warnings: Warning[] = []
  const skipped: string[] = []

  list.forEach((entry, i) => {
    const label = isObject(entry) && typeof entry.name === 'string' && entry.name ? entry.name.slice(0, 120) : `quadro ${i + 1}`
    if (!isObject(entry) || typeof entry.svg !== 'string') return void skipped.push(`${label}: sem o texto do SVG`)
    if (entry.svg.length > MAX_SVG_BYTES) return void skipped.push(`${label}: grande demais`)
    try {
      const { frame, warnings: w } = parseFrame(entry.svg, label)
      warnings.push(...w)
      const easing = typeof entry.easing === 'string' ? parseEasing(entry.easing) : null
      frames.push({
        id: nextId(),
        name: label,
        frame,
        warnings: w,
        weight: number(entry.weight, 1, MIN_WEIGHT, 1000),
        ...(easing ? { easing } : {}),
      })
    } catch (e) {
      if (!(e instanceof FrameParseError)) throw e
      skipped.push(e.message)
    }
  })

  const name = typeof migrated.name === 'string' && migrated.name.trim() ? migrated.name.trim().slice(0, 120) : DEFAULT_NAME
  return { ok: true, project: { name, frames, settings: readSettings(migrated.settings) }, warnings, skipped }
}

/** Um nome de arquivo seguro a partir do nome do projeto. */
export function fileNameFor(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `${slug || 'projeto'}${FILE_EXTENSION}`
}
