import { trackKey, type Track } from '../core/index.ts'

interface Props {
  tracks: Track[]
  disabled: string[]
  onToggle: (keys: string[], enabled: boolean) => void
}

/** Cada propriedade animada de cada elemento, para ligar e desligar e ver o que cada uma faz. */
export function TracksPanel({ tracks, disabled, onToggle }: Props) {
  if (tracks.length === 0) return null
  const off = new Set(disabled)
  const groups = new Map<string, Track[]>()
  for (const t of tracks) groups.set(t.id, [...(groups.get(t.id) ?? []), t])
  const on = tracks.filter((t) => !off.has(trackKey(t))).length

  return (
    <details className="tracks" data-testid="tracks">
      <summary>
        Faixas <span className="badge">{on} de {tracks.length} ligadas</span>
      </summary>
      <div className="track-groups">
        {[...groups].map(([id, list]) => {
          const enabled = list.filter((t) => !off.has(trackKey(t))).length
          return (
            <fieldset key={id} className="track-group">
              <legend>
                <label>
                  <input
                    type="checkbox"
                    checked={enabled === list.length}
                    ref={(el) => {
                      if (el) el.indeterminate = enabled > 0 && enabled < list.length
                    }}
                    data-testid="track-toggle-all"
                    onChange={(e) => onToggle(list.map(trackKey), e.target.checked)}
                  />{' '}
                  <code>#{id}</code>
                </label>
              </legend>
              {list.map((t) => (
                <label key={t.property} className="track">
                  <input type="checkbox" checked={!off.has(trackKey(t))} data-testid="track-toggle" data-key={trackKey(t)} onChange={(e) => onToggle([trackKey(t)], e.target.checked)} />
                  {t.property}
                </label>
              ))}
            </fieldset>
          )
        })}
      </div>
    </details>
  )
}
