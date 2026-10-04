import { useRef, useState, type DragEvent } from 'react'
import { serialize } from '../core/index.ts'
import type { FrameItem } from '../app/project.ts'
import { useBlobUrl } from './useBlobUrl.ts'

/** A miniatura é um `<img>` de blob: dentro dele o SVG não executa script, uma barreira a mais além do sanitizador. */
function Thumb({ item }: { item: FrameItem }) {
  const url = useBlobUrl(serialize(item.frame.root))
  return url ? <img src={url} alt={`Quadro ${item.name}`} draggable={false} /> : null
}

interface Props {
  items: FrameItem[]
  selectedId: string | null
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onMove: (from: number, to: number) => void
  onFiles: (files: File[]) => void
}

export function FrameStrip({ items, selectedId, onSelect, onRemove, onMove, onFiles }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)

  const reorderDrag = (e: DragEvent) => dragFrom !== null && !e.dataTransfer.types.includes('Files')

  return (
    <section className="frames" aria-label="Quadros">
      <ol className="frame-list" data-testid="frame-list">
        {items.map((item, i) => (
          <li
            key={item.id}
            className={`frame${item.id === selectedId ? ' selected' : ''}${dragOver === i ? ' drop-target' : ''}`}
            data-testid="frame-item"
            draggable
            onClick={() => onSelect(item.id)}
            onDragStart={(e) => {
              setDragFrom(i)
              e.dataTransfer.effectAllowed = 'move'
              e.dataTransfer.setData('text/plain', String(i))
            }}
            onDragOver={(e) => {
              if (!reorderDrag(e)) return
              e.preventDefault()
              setDragOver(i)
            }}
            onDrop={(e) => {
              if (!reorderDrag(e)) return
              e.preventDefault()
              e.stopPropagation()
              onMove(dragFrom!, i)
              setDragFrom(null)
              setDragOver(null)
            }}
            onDragEnd={() => {
              setDragFrom(null)
              setDragOver(null)
            }}
          >
            <span className="frame-number">{i + 1}</span>
            <Thumb item={item} />
            <span className="frame-name" data-testid="frame-name" title={item.name}>
              {item.name}
            </span>
            <span className="frame-actions">
              <button type="button" aria-label={`Mover ${item.name} para antes`} data-testid="frame-left" disabled={i === 0} onClick={(e) => (e.stopPropagation(), onMove(i, i - 1))}>
                ◀
              </button>
              <button type="button" aria-label={`Mover ${item.name} para depois`} data-testid="frame-right" disabled={i === items.length - 1} onClick={(e) => (e.stopPropagation(), onMove(i, i + 1))}>
                ▶
              </button>
              <button type="button" aria-label={`Remover ${item.name}`} data-testid="frame-remove" onClick={(e) => (e.stopPropagation(), onRemove(item.id))}>
                ✕
              </button>
            </span>
          </li>
        ))}
        {items.length === 0 && <li className="frames-empty">Arraste os SVGs dos quadros para cá, ou use o botão +</li>}
      </ol>

      <label className="add-frames" htmlFor="add-file" title="Adicionar quadros">
        +
      </label>
      <input
        ref={input}
        id="add-file"
        type="file"
        accept="image/svg+xml,.svg"
        multiple
        data-testid="file-input"
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
    </section>
  )
}
