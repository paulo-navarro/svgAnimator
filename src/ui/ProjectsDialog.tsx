import { useEffect, useRef } from 'react'
import type { StoredProject } from '../app/store.ts'

interface Props {
  projects: StoredProject[]
  currentId: string | null
  onOpen: (id: string) => void
  onDelete: (id: string) => void
  onNew: () => void
  onClose: () => void
}

export function ProjectsDialog({ projects, currentId, onOpen, onDelete, onNew, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    box.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="overlay" onClick={onClose}>
      <div ref={box} className="dialog" role="dialog" aria-modal="true" aria-label="Projetos salvos" tabIndex={-1} data-testid="projects-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="dialog-head">
          <h2>Projetos salvos neste navegador</h2>
          <button type="button" onClick={onClose} aria-label="Fechar">✕</button>
        </div>
        {projects.length === 0 ? (
          <p className="muted">Nenhum projeto salvo ainda. O que você fizer é guardado sozinho.</p>
        ) : (
          <ul className="project-list" data-testid="project-list">
            {projects.map((p) => (
              <li key={p.id} className={p.id === currentId ? 'current' : ''} data-testid="project-item">
                <div>
                  <strong data-testid="project-item-name">{p.name}</strong>
                  <span className="muted">
                    {' '}
                    · {p.frames} quadro{p.frames === 1 ? '' : 's'} · {new Date(p.updatedAt).toLocaleString('pt-BR')}
                    {p.id === currentId ? ' · aberto' : ''}
                  </span>
                </div>
                <span className="project-actions">
                  <button type="button" data-testid="project-open" disabled={p.id === currentId} onClick={() => onOpen(p.id)}>Abrir</button>
                  <button type="button" data-testid="project-delete" onClick={() => onDelete(p.id)}>Excluir</button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <button type="button" data-testid="project-new" onClick={onNew}>+ Novo projeto</button>
      </div>
    </div>
  )
}
