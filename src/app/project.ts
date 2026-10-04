import type { AnimationOptions, Direction, FillMode, Frame, PathMode, Warning } from '../core/index.ts'

/** Um quadro na lista. O `id` é do app (não do SVG) e não muda quando o quadro é reordenado. */
export interface FrameItem {
  id: string
  name: string
  frame: Frame
  /** Avisos da leitura (o que o sanitizador tirou). Os da animação saem do `buildAnimation`. */
  warnings: Warning[]
  /** Tempo relativo do trecho que vai deste quadro até o próximo. */
  weight: number
  /** Easing desse trecho; `undefined` usa o padrão. */
  easing?: string
}

export interface Settings {
  /** Segundos. */
  duration: number
  /** Segundos. */
  delay: number
  infinite: boolean
  /** Usado quando `infinite` é falso. */
  iterations: number
  direction: Direction
  fill: FillMode
  /** Espera no fim, no mesmo peso dos trechos. */
  hold: number
  matchByPosition: boolean
  /** Faixas desligadas (`id|propriedade`). */
  disabledTracks: string[]
  /** Como a forma do path (`d`) é animada: nativa, flipbook ou os dois. */
  pathMode: PathMode
  /** Interpola paths de estruturas diferentes. */
  morph: boolean
  /** Passos por trecho de path (interpolação e flipbook). */
  morphSteps: number
  reducedMotion: boolean
  compact: boolean
}

export interface Project {
  name: string
  frames: FrameItem[]
  settings: Settings
}

export const DEFAULT_NAME = 'Sem título'

export const defaultSettings: Settings = {
  duration: 1,
  delay: 0,
  infinite: true,
  iterations: 1,
  direction: 'normal',
  fill: 'none',
  hold: 0,
  matchByPosition: false,
  disabledTracks: [],
  pathMode: 'native',
  morph: true,
  morphSteps: 12,
  reducedMotion: true,
  compact: false,
}

export const initialProject: Project = { name: DEFAULT_NAME, frames: [], settings: defaultSettings }

export function toOptions(project: Project): Partial<AnimationOptions> {
  const s = project.settings
  return {
    duration: s.duration,
    delay: s.delay,
    iterationCount: s.infinite ? 'infinite' : s.iterations,
    direction: s.direction,
    fill: s.fill,
    hold: s.hold,
    matchByPosition: s.matchByPosition,
    disabled: s.disabledTracks,
    pathMode: s.pathMode,
    morph: s.morph,
    morphSteps: s.morphSteps,
    reducedMotion: s.reducedMotion,
    compact: s.compact,
    frames: project.frames.map((f) => ({ weight: f.weight, easing: f.easing })),
  }
}

/** Os pesos por bloco da linha do tempo: um por trecho entre quadros e, por último, a espera do fim. */
export function weightsOf(frames: FrameItem[], hold: number): number[] {
  return [...frames.slice(0, -1).map((f) => f.weight), hold]
}

let counter = 0
/** `crypto.randomUUID` só existe em contexto seguro, e o dev também abre por http na rede local. */
export const nextId = () => `f${++counter}`

/** Um identificador para guardar o projeto. Sem `crypto.randomUUID` pelo mesmo motivo. */
export const newProjectId = () => `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
