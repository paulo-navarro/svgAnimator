import type { FrameItem } from '../app/project.ts'
import { EasingEditor } from './EasingEditor.tsx'
import { NumberField } from './NumberField.tsx'
import { MIN_WEIGHT } from '../core/index.ts'

interface Props {
  item: FrameItem | undefined
  index: number
  count: number
  /** Duração do trecho, em segundos. */
  seconds: number
  onWeight: (weight: number) => void
  onEasing: (easing: string | undefined, coalesce: boolean) => void
}

/** Tempo e easing do quadro escolhido. O peso e o easing valem para o trecho que começa nele. */
export function FramePanel({ item, index, count, seconds, onWeight, onEasing }: Props) {
  if (!item) return <section className="frame-panel muted" aria-label="Quadro escolhido">Escolha um quadro para ajustar o tempo e o easing dele.</section>

  const last = index === count - 1
  return (
    <section className="frame-panel" aria-label="Quadro escolhido" data-testid="frame-panel">
      <h2>
        Quadro {index + 1} <span className="muted">{item.name}</span>
      </h2>
      {last ? (
        <p className="muted">Este é o último quadro: não começa um trecho. Para segurá-lo antes de repetir, use "Espera no fim" nos ajustes.</p>
      ) : (
        <>
          <NumberField label="Tempo até o próximo quadro (peso)" value={item.weight} min={MIN_WEIGHT} step={0.1} testId="weight" onChange={onWeight} coalesce />
          <p className="muted" data-testid="seconds">
            {seconds.toFixed(2)} s
          </p>
          <EasingEditor value={item.easing} onChange={onEasing} />
        </>
      )}
    </section>
  )
}
