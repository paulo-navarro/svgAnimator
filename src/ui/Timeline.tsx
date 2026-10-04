import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { MIN_WEIGHT } from '../core/index.ts'
import type { FrameItem } from '../app/project.ts'
import { resizeWeight } from '../app/timeline.ts'

interface Props {
  items: FrameItem[]
  /** Posição de cada quadro no tempo, em %. */
  positions: number[]
  /** Um peso por bloco: os trechos entre quadros e, por último, a espera do fim. */
  weights: number[]
  hold: number
  /** Duração total, em segundos. */
  duration: number
  selectedId: string | null
  paused: boolean
  getProgress: () => number | null
  onSelectFrame: (index: number) => void
  onWeight: (index: number, weight: number, coalesce: boolean) => void
  onHold: (weight: number, coalesce: boolean) => void
  onSeek: (q: number) => void
  onStep: (to: 'first' | 'prev' | 'next' | 'last') => void
  onTogglePlay: () => void
}

/**
 * A linha do tempo: cada trecho entre dois quadros é um bloco com largura proporcional ao
 * tempo, e arrastar a borda dele muda o peso. Clicar ou arrastar no fundo posiciona a
 * animação; a cabeça de reprodução lê a posição da própria animação a cada quadro de tela.
 */
export function Timeline({ items, positions, weights, hold, duration, selectedId, paused, getProgress, onSelectFrame, onWeight, onHold, onSeek, onStep, onTogglePlay }: Props) {
  const track = useRef<HTMLDivElement>(null)
  const playhead = useRef<HTMLDivElement>(null)
  const readout = useRef<HTMLSpanElement>(null)
  const scrubbing = useRef(false)
  const n = items.length

  useEffect(() => {
    let raf = 0
    const tick = () => {
      const q = getProgress()
      if (q !== null && playhead.current) {
        playhead.current.style.left = `${q * 100}%`
        playhead.current.dataset.progress = q.toFixed(4)
        if (readout.current) readout.current.textContent = `${(q * duration).toFixed(2)} s`
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [getProgress, duration])

  const fractionAt = (clientX: number) => {
    const box = track.current!.getBoundingClientRect()
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width))
  }

  const scrub = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-no-scrub]')) return
    scrubbing.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    onSeek(fractionAt(e.clientX))
  }

  const blocks = Array.from({ length: n - 1 }, (_, i) => ({ index: i, start: positions[i], end: positions[i + 1] }))
  const holdStart = positions[n - 1] ?? 100

  const resizeBy = (index: number, clientX: number, coalesce: boolean) => {
    const start = index < n - 1 ? positions[index] : holdStart
    const f = fractionAt(clientX) - start / 100
    const w = resizeWeight(weights, index, f)
    if (index < n - 1) onWeight(index, Math.max(MIN_WEIGHT, w), coalesce)
    else onHold(w < MIN_WEIGHT ? 0 : w, coalesce)
  }

  const dragHandle = (index: number) => (e: PointerEvent<HTMLElement>) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const move = (ev: globalThis.PointerEvent) => resizeBy(index, ev.clientX, true)
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const nudge = (index: number) => (e: KeyboardEvent<HTMLElement>) => {
    const step = e.key === 'ArrowRight' ? 0.1 : e.key === 'ArrowLeft' ? -0.1 : 0
    if (!step) return
    e.preventDefault()
    const w = Math.round((weights[index] + step) * 100) / 100
    if (index < n - 1) onWeight(index, Math.max(MIN_WEIGHT, w), false)
    else onHold(Math.max(0, w), false)
  }

  const seconds = (weight: number) => (weights.reduce((a, b) => a + b, 0) === 0 ? 0 : (weight / weights.reduce((a, b) => a + b, 0)) * duration)

  if (n < 2) return null

  return (
    <section className="timeline" aria-label="Linha do tempo" data-testid="timeline">
      <div className="transport">
        <button type="button" data-testid="step-first" title="Ir ao início" onClick={() => onStep('first')}>⏮</button>
        <button type="button" data-testid="step-prev" title="Quadro-chave anterior" onClick={() => onStep('prev')}>◀▎</button>
        <button type="button" data-testid="transport-play" aria-pressed={!paused} title="Tocar ou pausar (espaço)" onClick={onTogglePlay}>
          {paused ? '▶' : '⏸'}
        </button>
        <button type="button" data-testid="step-next" title="Próximo quadro-chave" onClick={() => onStep('next')}>▎▶</button>
        <button type="button" data-testid="step-last" title="Ir ao fim" onClick={() => onStep('last')}>⏭</button>
        <span className="readout" aria-live="off">
          <span ref={readout} data-testid="readout">0.00 s</span> / {duration.toFixed(2)} s
        </span>
      </div>

      <div className="track-wrap">
        <div ref={track} className="track-area" data-testid="timeline-track" onPointerDown={scrub} onPointerMove={(e) => scrubbing.current && onSeek(fractionAt(e.clientX))} onPointerUp={() => (scrubbing.current = false)} onPointerCancel={() => (scrubbing.current = false)}>
          {blocks.map((b) => (
            <div key={items[b.index].id} className={`block${items[b.index].id === selectedId ? ' selected' : ''}`} data-testid="timeline-block" style={{ left: `${b.start}%`, width: `${b.end - b.start}%` }}>
              <span className="block-label">
                {seconds(weights[b.index]).toFixed(2)}s{items[b.index].easing ? ` · ${items[b.index].easing!.replace(/cubic-bezier.*/, 'curva')}` : ''}
              </span>
              <span
                className="handle"
                data-no-scrub
                data-testid="timeline-handle"
                role="separator"
                aria-orientation="vertical"
                aria-label={`Ajustar o tempo do trecho ${b.index + 1} ao ${b.index + 2}`}
                aria-valuenow={weights[b.index]}
                tabIndex={0}
                onPointerDown={dragHandle(b.index)}
                onKeyDown={nudge(b.index)}
              />
            </div>
          ))}

          {hold > 0 && (
            <div className="block hold" data-testid="timeline-hold" style={{ left: `${holdStart}%`, width: `${100 - holdStart}%` }}>
              <span className="block-label">espera {seconds(hold).toFixed(2)}s</span>
              <span className="handle" data-no-scrub data-testid="timeline-hold-handle" role="separator" aria-orientation="vertical" aria-label="Ajustar a espera no fim" aria-valuenow={hold} tabIndex={0} onPointerDown={dragHandle(n - 1)} onKeyDown={nudge(n - 1)} />
            </div>
          )}

          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              data-no-scrub
              data-testid="timeline-marker"
              className={`marker${item.id === selectedId ? ' selected' : ''}`}
              style={{ left: `${positions[i]}%` }}
              title={`Quadro ${i + 1}: ${item.name}`}
              onClick={() => onSelectFrame(i)}
            >
              {i + 1}
            </button>
          ))}

          <div ref={playhead} className="playhead" data-testid="playhead" aria-hidden />
        </div>
      </div>
    </section>
  )
}
