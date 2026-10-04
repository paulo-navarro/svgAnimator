/** Elemento de um quadro, em dados puros: nada aqui aponta para o DOM. */
export interface SvgNode {
  tag: string
  attrs: Record<string, string>
  /** Elementos filhos e, onde faz sentido (`title`, `text`...), texto. */
  children: (SvgNode | string)[]
}

/** Um quadro já lido e sanitizado. */
export interface Frame {
  name: string
  root: SvgNode
}

export type WarningCode =
  | 'no-id'
  | 'duplicate-id'
  | 'missing-in-frame'
  | 'only-in-later-frames'
  | 'sanitized'
  | 'stylesheet-removed'
  | 'invalid-transform'
  | 'transform-as-matrix'
  | 'path-mismatch'
  | 'too-few-frames'
  | 'invalid-easing'
  | 'position-matched'
  | 'path-morphed'
  | 'flipbook-clamped'
  | 'large-output'

export interface Warning {
  code: WarningCode
  message: string
  /** Índice do quadro, quando o aviso é de um quadro só. */
  frame?: number
  /** `id` do elemento, quando o aviso é de um elemento só. */
  id?: string
}

/** O valor de uma propriedade num quadro. `undefined`: o elemento não existe ou não a define. */
export interface Key {
  frame: number
  value: string | undefined
}

/** Uma propriedade de um elemento (por `id`) ao longo dos quadros. Sempre uma key por quadro. */
export interface Track {
  id: string
  property: string
  keys: Key[]
}

export type Direction = 'normal' | 'reverse' | 'alternate' | 'alternate-reverse'

export type FillMode = 'none' | 'forwards' | 'backwards' | 'both'

/**
 * O tempo de um quadro. `weight` é o tempo relativo do trecho que vai deste quadro até o
 * próximo (a soma dos pesos é o tempo total). `easing` vale para esse trecho.
 */
export interface FrameTiming {
  weight: number
  easing?: string
}

export interface AnimationOptions {
  /** Segundos. */
  duration: number
  /** Segundos. */
  delay: number
  iterationCount: number | 'infinite'
  direction: Direction
  /** `animation-timing-function` de todos os trechos que não tiverem easing próprio. */
  timing: string
  fill: FillMode
  /** Tempo, no mesmo peso dos trechos, em que o último quadro fica parado antes de repetir. */
  hold: number
  /** Um por quadro, na ordem. Sem isso, todos pesam 1 e usam `timing`. */
  frames?: FrameTiming[]
  /** Casa por posição na árvore os elementos que não têm `id`. */
  matchByPosition: boolean
  /** Faixas desligadas, no formato de `trackKey`. */
  disabled: string[]
  /**
   * Como o `d` (a forma do path) é animado. `native`: propriedade `d` do CSS, que o WebKit não
   * anima. `flipbook`: cada passo vira um elemento e `visibility` mostra um de cada vez, o que
   * funciona em todo navegador. `fallback`: os dois no mesmo arquivo, separados por `@supports`.
   */
  pathMode: PathMode
  /** Interpola paths de estruturas diferentes (o navegador não faz isso sozinho). */
  morph: boolean
  /** Em quantos passos se divide um trecho de path quando ele é interpolado ou vira flipbook. */
  morphSteps: number
  /** `@media (prefers-reduced-motion: reduce)` que desliga a animação. */
  reducedMotion: boolean
  /** CSS numa linha só, sem recuo. */
  compact: boolean
}

export type PathMode = 'native' | 'flipbook' | 'fallback'

export const defaultOptions: AnimationOptions = {
  duration: 1,
  delay: 0,
  iterationCount: 'infinite',
  direction: 'normal',
  timing: 'ease',
  fill: 'none',
  hold: 0,
  matchByPosition: false,
  disabled: [],
  pathMode: 'native',
  morph: true,
  morphSteps: 12,
  reducedMotion: true,
  compact: false,
}

export interface AnimationResult {
  /** O SVG do primeiro quadro, com a classe do projeto e o `<style>` dentro. */
  svg: string
  /** Só o CSS (o mesmo que está dentro do `<style>`). */
  css: string
  /** Todas as faixas encontradas, inclusive as desligadas (essas ficam de fora do CSS). */
  tracks: Track[]
  warnings: Warning[]
  /** Tamanho do SVG gerado, em bytes. */
  bytes: number
}

/** A chave de uma faixa, para ligar e desligar. */
export const trackKey = (t: Pick<Track, 'id' | 'property'>) => `${t.id}|${t.property}`
