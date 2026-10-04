import { useRef } from 'react'
import { parseEasing } from '../core/index.ts'

type Curve = [number, number, number, number]

const PRESETS: Record<string, Curve> = {
  linear: [0, 0, 1, 1],
  ease: [0.25, 0.1, 0.25, 1],
  'ease-in': [0.42, 0, 1, 1],
  'ease-out': [0, 0, 0.58, 1],
  'ease-in-out': [0.42, 0, 0.58, 1],
}

const round = (n: number) => Math.round(n * 100) / 100
const bezier = (c: Curve) => `cubic-bezier(${c.join(', ')})`

/** Lê `cubic-bezier(...)` ou um nome; `null` para o que não tem curva (steps). */
function curveOf(value: string | undefined): Curve | null {
  if (!value) return PRESETS.ease
  if (value in PRESETS) return PRESETS[value]
  const m = /^cubic-bezier\(([^)]*)\)$/.exec(value)
  if (!m) return null
  const n = m[1].split(',').map(Number)
  return n.length === 4 && n.every(Number.isFinite) ? (n as Curve) : null
}

// A caixa do desenho: x de 0 a 1 vira 30 a 130; y de -0,5 a 1,5 vira 200 a 0.
const X = (x: number) => 30 + x * 100
const Y = (y: number) => 150 - y * 100

interface Props {
  value: string | undefined
  onChange: (value: string | undefined, coalesce: boolean) => void
}

export function EasingEditor({ value, onChange }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const curve = curveOf(value)
  const isPreset = value === undefined || value in PRESETS
  const custom = !isPreset && curve !== null
  const draw = curve ?? PRESETS.linear

  const setCurve = (c: Curve, coalesce: boolean) => onChange(parseEasing(bezier(c)) ?? undefined, coalesce)

  const drag = (which: 0 | 1) => (e: React.PointerEvent<SVGCircleElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => {
      const box = svg.current!.getBoundingClientRect()
      const px = ((ev.clientX - box.left) / box.width) * 160
      const py = ((ev.clientY - box.top) / box.height) * 200
      const x = round(Math.min(1, Math.max(0, (px - 30) / 100)))
      const y = round(Math.min(1.5, Math.max(-0.5, (150 - py) / 100)))
      const next: Curve = [...draw]
      next[which * 2] = x
      next[which * 2 + 1] = y
      setCurve(next, true)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const [x1, y1, x2, y2] = draw
  const label = custom ? 'personalizado' : (value ?? '')

  return (
    <div className="easing" data-testid="easing-editor">
      <label className="field">
        <span>Easing do trecho</span>
        <select
          value={custom ? 'custom' : (value ?? '')}
          data-testid="easing-select"
          onChange={(e) => {
            const v = e.target.value
            if (v === '') onChange(undefined, false)
            else if (v === 'custom') setCurve(draw, false)
            else onChange(v, false)
          }}
        >
          <option value="">padrão do projeto</option>
          {Object.keys(PRESETS).map((k) => (
            <option key={k}>{k}</option>
          ))}
          <option>step-end</option>
          <option value="custom">personalizado…</option>
          {!isPreset && !custom && value !== 'step-end' && <option value={value}>{value}</option>}
        </select>
      </label>

      <svg ref={svg} viewBox="0 0 160 200" className="curve" data-testid="curve" role="img" aria-label={`Curva de easing: ${label}`}>
        <rect x={X(0)} y={Y(1)} width="100" height="100" className="curve-box" />
        <line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} className="curve-diag" />
        <line x1={X(0)} y1={Y(0)} x2={X(x1)} y2={Y(y1)} className="curve-arm" />
        <line x1={X(1)} y1={Y(1)} x2={X(x2)} y2={Y(y2)} className="curve-arm" />
        <path d={`M ${X(0)} ${Y(0)} C ${X(x1)} ${Y(y1)}, ${X(x2)} ${Y(y2)}, ${X(1)} ${Y(1)}`} className="curve-line" />
        {curve && (
          <>
            <circle cx={X(x1)} cy={Y(y1)} r="7" className="curve-handle" data-testid="curve-handle-1" onPointerDown={drag(0)} />
            <circle cx={X(x2)} cy={Y(y2)} r="7" className="curve-handle" data-testid="curve-handle-2" onPointerDown={drag(1)} />
          </>
        )}
      </svg>

      {custom && (
        <div className="easing-numbers">
          {(['x1', 'y1', 'x2', 'y2'] as const).map((name, i) => (
            <label key={name}>
              {name}
              <input
                type="number"
                step="0.05"
                min={name.startsWith('x') ? 0 : -0.5}
                max={name.startsWith('x') ? 1 : 1.5}
                value={draw[i]}
                data-testid={`easing-${name}`}
                onChange={(e) => {
                  const n = e.target.valueAsNumber
                  if (!Number.isFinite(n)) return
                  const next: Curve = [...draw]
                  next[i] = n
                  setCurve(next, true)
                }}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  )
}
