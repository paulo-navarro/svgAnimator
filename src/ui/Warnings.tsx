import type { Warning } from '../core/index.ts'

export interface Notice {
  key: string
  kind: 'error' | 'warning'
  message: string
  /** Índice do quadro a que o aviso se refere. */
  frame?: number
  /** `id` do elemento a que o aviso se refere. */
  id?: string
  onDismiss?: () => void
}

/** Um aviso da animação como item de lista. */
export function fromWarning(w: Warning, i: number): Notice {
  return { key: `${w.code}:${w.frame ?? ''}:${w.id ?? ''}:${i}`, kind: 'warning', message: w.message, frame: w.frame, id: w.id }
}

interface Props {
  notices: Notice[]
  onPick: (notice: Notice) => void
}

export function Warnings({ notices, onPick }: Props) {
  if (notices.length === 0) return null
  return (
    <section className="notices" aria-label="Avisos" data-testid="notices">
      <h2>
        Avisos <span className="badge">{notices.length}</span>
      </h2>
      <ul>
        {notices.map((n) => (
          <li key={n.key} className={n.kind} data-testid={n.kind === 'error' ? 'error' : 'warning'}>
            <button type="button" className="notice-text" onClick={() => onPick(n)}>
              <span aria-hidden>{n.kind === 'error' ? '✖' : '⚠'}</span> {n.message}
            </button>
            {n.onDismiss && (
              <button type="button" aria-label="Dispensar" className="notice-x" onClick={n.onDismiss}>
                ✕
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
