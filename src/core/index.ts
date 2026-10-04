// O core não importa React nem toca em `document`: recebe texto de SVG e devolve
// modelo e texto de animação.
export const CORE_VERSION = '0.1.0'

export { buildAnimation } from './animate.ts'
export { serialize } from './serialize.ts'
export { defaultOptions, trackKey } from './types.ts'
export { inverseEasing, parseEasing } from './easing.ts'
export { keyframePositions, MIN_WEIGHT, weightOf } from './time.ts'
export type { AnimationOptions, AnimationResult, Direction, PathMode, FillMode, Frame, FrameTiming, Key, SvgNode, Track, Warning, WarningCode } from './types.ts'
export { FrameParseError, parseFrame, parseFrames, readTexts } from './parse.ts'
