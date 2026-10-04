import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type DragEvent } from 'react'
import { createHistory, reduce } from './app/history.ts'
import { DEFAULT_NAME, initialProject, newProjectId, nextId, toOptions, weightsOf, type FrameItem, type Project, type Settings as SettingsData } from './app/project.ts'
import { exportProject, fileNameFor, importProject } from './app/projectFile.ts'
import { deleteProject, listProjects, saveProject, storageAvailable, type StoredProject } from './app/store.ts'
import { DOWNLOAD_NAME, extractCss } from './app/svgText.ts'
import { stepKeyframe } from './app/timeline.ts'
import { buildAnimation, keyframePositions, parseFrames, readTexts } from './core/index.ts'
import { CodeEditor, type EditorHandle } from './ui/CodeEditor.tsx'
import { FramePanel } from './ui/FramePanel.tsx'
import { FrameStrip } from './ui/FrameStrip.tsx'
import { Onion } from './ui/Onion.tsx'
import { ProjectsDialog } from './ui/ProjectsDialog.tsx'
import { Scene, type SceneHandle } from './ui/Scene.tsx'
import { Settings } from './ui/Settings.tsx'
import { Timeline } from './ui/Timeline.tsx'
import { TracksPanel } from './ui/TracksPanel.tsx'
import { fromWarning, Warnings, type Notice } from './ui/Warnings.tsx'

/** Um SVG de desenho tem alguns KB; com bitmap embutido pode chegar a MB. Acima disso a aba trava para ler. */
const MAX_FILE_BYTES = 10 * 1024 * 1024

const prefersReducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Segura o valor por `ms` antes de repassar (a prévia não recarrega a cada tecla do editor). Com 0, passa direto. */
function useDebounced<T>(value: T, ms: number): T {
  const [held, setHeld] = useState(value)
  useEffect(() => {
    // Mesmo com 0 o valor guardado acompanha: senão, ao começar a editar, a prévia voltaria a um valor velho.
    if (ms === 0) {
      setHeld(value)
      return
    }
    const t = setTimeout(() => setHeld(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return ms === 0 ? value : held
}

/** Teclas que já significam algo no campo em foco não viram atalho do app. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(target.tagName))

function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** `navigator.clipboard` só existe em contexto seguro; o dev também abre por http na rede local. */
async function copy(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    /* cai para o método antigo */
  }
  const area = document.createElement('textarea')
  area.value = text
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.append(area)
  area.select()
  try {
    return document.execCommand('copy')
  } finally {
    area.remove()
  }
}

const formatBytes = (n: number) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`)

type SaveStatus = 'idle' | 'saving' | 'saved' | 'unavailable' | 'error'
const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: '',
  saving: 'Salvando…',
  saved: 'Salvo neste navegador',
  unavailable: 'Sem salvamento automático: o navegador não deixa guardar dados aqui',
  error: 'Não consegui salvar',
}

export function App() {
  const [history, dispatch] = useReducer(reduce, initialProject, createHistory)
  const project = history.present
  const projectRef = useRef(project)
  projectRef.current = project
  const historyRef = useRef(history)
  historyRef.current = history

  const reduced = useMemo(prefersReducedMotion, [])
  const [paused, setPaused] = useState(reduced)
  const [onion, setOnion] = useState(false)
  const [onionOpacity, setOnionOpacity] = useState(0.6)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [edited, setEdited] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)
  const [failures, setFailures] = useState<{ key: string; name: string; error: string }[]>([])
  const [toast, setToast] = useState('')
  const [dragging, setDragging] = useState(false)
  const editor = useRef<EditorHandle>(null)
  const scene = useRef<SceneHandle>(null)

  // ── Projeto salvo ────────────────────────────────────────────
  const [projectId, setProjectId] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [dialog, setDialog] = useState<StoredProject[] | null>(null)

  const result = useMemo(() => buildAnimation(project.frames.map((f) => f.frame), toOptions(project)), [project])
  const { duration } = project.settings
  const weights = useMemo(() => weightsOf(project.frames, project.settings.hold), [project.frames, project.settings.hold])
  const timing = useMemo(() => keyframePositions(project.frames.length, project.frames.map((f) => ({ weight: f.weight })), project.settings.hold), [project.frames, project.settings.hold])

  // Quem pede menos movimento e aperta "Tocar" quer ver a animação: o `@media` que o arquivo leva (e que vale
  // para quem o assistir) desligaria a prévia. Só nesse caso a prévia é gerada sem ele; o texto do editor e o
  // que se baixa continuam com a regra.
  const previewResult = useMemo(
    () => (reduced && project.settings.reducedMotion ? buildAnimation(project.frames.map((f) => f.frame), { ...toOptions(project), reducedMotion: false }) : result),
    [reduced, project, result],
  )

  // O editor mostra o texto que toca. Editar à mão fixa o texto até "Restaurar".
  const text = edited ?? result.svg
  const previewText = useDebounced(edited ?? previewResult.svg, edited === null ? 0 : 250)

  const say = useCallback((message: string) => {
    setToast(message)
    setTimeout(() => setToast((t) => (t === message ? '' : t)), 2500)
  }, [])

  const load = useCallback((next: Project, id: string | null) => {
    dispatch({ type: 'load', project: next })
    setProjectId(id)
    setEdited(null)
    setSelectedId(next.frames[0]?.id ?? null)
    setFailures([])
  }, [])

  // Ao abrir, volta ao projeto mais recente. Se o usuário já enviou algo antes de a leitura terminar, não sobrescreve.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      if (!storageAvailable()) {
        setSaveStatus('unavailable')
        setReady(true)
        return
      }
      try {
        const [latest] = await listProjects()
        if (cancelled) return
        const untouched = historyRef.current.past.length === 0 && projectRef.current.frames.length === 0
        if (latest && untouched) {
          const r = importProject(latest.data)
          if (r.ok) load(r.project, latest.id)
        }
      } catch {
        if (!cancelled) setSaveStatus('unavailable')
      } finally {
        if (!cancelled) setReady(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [load])

  // Salva sozinho, um pouco depois da última mudança. Projeto vazio e nunca salvo não vira registro.
  useEffect(() => {
    if (!ready || saveStatus === 'unavailable') return
    if (projectId === null && project.frames.length === 0) return
    setSaveStatus('saving')
    const timer = setTimeout(async () => {
      const id = projectId ?? newProjectId()
      try {
        await saveProject({ id, name: project.name, updatedAt: Date.now(), frames: project.frames.length, data: exportProject(project) })
        setProjectId(id)
        setSaveStatus('saved')
      } catch {
        setSaveStatus('error')
      }
    }, 700)
    return () => clearTimeout(timer)
    // `saveStatus` não entra: mudar o status não deve reiniciar o relógio.
  }, [project, projectId, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const openDialog = async () => {
    try {
      setDialog(await listProjects())
    } catch {
      setDialog([])
    }
  }

  const addFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return
      const errors: { key: string; name: string; error: string }[] = []
      const accepted = files.filter((f) => {
        if (f.size <= MAX_FILE_BYTES) return true
        errors.push({ key: nextId(), name: f.name, error: `${f.name}: grande demais (${(f.size / 1048576).toFixed(1)} MB; o limite é ${MAX_FILE_BYTES / 1048576} MB)` })
        return false
      })
      const parsed = parseFrames(await readTexts(accepted))
      const items: FrameItem[] = []
      parsed.forEach((r, i) => {
        if (r.ok) items.push({ id: nextId(), name: r.name, frame: r.frame, warnings: r.warnings, weight: 1 })
        else errors.push({ key: `${nextId()}-${i}`, name: r.name, error: r.error })
      })
      if (items.length > 0) {
        dispatch({ type: 'add', items })
        setSelectedId(items.at(-1)!.id)
      }
      if (errors.length > 0) setFailures((f) => [...f, ...errors])
    },
    [dispatch],
  )

  const importFile = async (file: File | undefined) => {
    if (!file) return
    const r = importProject(await file.text())
    if (!r.ok) return void setFailures((f) => [...f, { key: nextId(), name: file.name, error: `${file.name}: ${r.error}` }])
    load(r.project, null)
    if (r.skipped.length > 0) setFailures(r.skipped.map((s) => ({ key: nextId(), name: s, error: s })))
    say(`Projeto "${r.project.name}" aberto`)
  }

  const remove = (id: string) => {
    const i = project.frames.findIndex((f) => f.id === id)
    dispatch({ type: 'remove', id })
    if (selectedId === id) setSelectedId((project.frames[i + 1] ?? project.frames[i - 1])?.id ?? null)
  }

  const selectedIndex = project.frames.findIndex((f) => f.id === selectedId)
  const selected = project.frames[selectedIndex]

  // ── Tempo ────────────────────────────────────────────────────
  const getProgress = useCallback(() => scene.current?.progress() ?? null, [])

  const seek = useCallback((q: number) => {
    setPaused(true)
    scene.current?.seek(q)
  }, [])

  const step = (to: 'first' | 'prev' | 'next' | 'last') => {
    if (to === 'first') return seek(0)
    if (to === 'last') return seek(1)
    const target = stepKeyframe(timing.positions, (getProgress() ?? 0) * 100, to === 'next' ? 1 : -1)
    if (target !== null) seek(target / 100)
  }

  const changeSettings = (patch: Partial<SettingsData>, coalesce = false) => dispatch({ type: 'settings', patch, coalesce })
  const setWeight = (index: number, weight: number, coalesce: boolean) => dispatch({ type: 'frame', id: project.frames[index].id, patch: { weight }, coalesce })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'z' && !typing(e.target)) {
        e.preventDefault()
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' })
      } else if (mod && e.key.toLowerCase() === 'y' && !typing(e.target)) {
        e.preventDefault()
        dispatch({ type: 'redo' })
      } else if (!mod && !e.altKey && !typing(e.target)) {
        if (e.key === ' ') {
          e.preventDefault()
          setPaused((p) => !p)
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          const n = project.frames.length
          if (n === 0) return
          e.preventDefault()
          const dir = e.key === 'ArrowLeft' ? -1 : 1
          const from = selectedIndex < 0 ? (dir > 0 ? -1 : n) : selectedIndex
          setSelectedId(project.frames[Math.min(n - 1, Math.max(0, from + dir))].id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [project.frames, selectedIndex])

  const notices: Notice[] = useMemo(
    () => [
      ...failures.map<Notice>((f) => ({ key: f.key, kind: 'error', message: f.error, onDismiss: () => setFailures((all) => all.filter((x) => x.key !== f.key)) })),
      ...project.frames.flatMap((item, index) => item.warnings.map<Notice>((w, i) => ({ key: `${item.id}:${w.code}:${i}`, kind: 'warning', message: w.message, frame: index }))),
      ...result.warnings.map(fromWarning),
    ],
    [failures, project.frames, result.warnings],
  )

  const pick = (n: Notice) => {
    if (n.frame !== undefined && project.frames[n.frame]) setSelectedId(project.frames[n.frame].id)
    if (n.id) editor.current?.reveal(`id="${n.id}"`)
  }

  const toggleTracks = (keys: string[], enabled: boolean) => {
    const off = new Set(project.settings.disabledTracks)
    for (const k of keys) (enabled ? off.delete(k) : off.add(k))
    changeSettings({ disabledTracks: [...off] })
  }

  const onDrag = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    setDragging(e.type !== 'dragleave' && e.type !== 'drop')
  }

  return (
    <div
      className={`app${dragging ? ' dragging' : ''}`}
      onDragEnter={onDrag}
      onDragOver={onDrag}
      onDragLeave={(e) => e.currentTarget === e.target && onDrag(e)}
      onDrop={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        onDrag(e)
        void addFiles(Array.from(e.dataTransfer.files))
      }}
    >
      <header className="topbar">
        <h1>SVG ANIMATOR</h1>
        <div className="toolbar">
          <button type="button" data-testid="undo" disabled={history.past.length === 0} onClick={() => dispatch({ type: 'undo' })} title="Desfazer (Ctrl+Z)">
            ↶ Desfazer
          </button>
          <button type="button" data-testid="redo" disabled={history.future.length === 0} onClick={() => dispatch({ type: 'redo' })} title="Refazer (Ctrl+Shift+Z)">
            ↷ Refazer
          </button>
          <button type="button" data-testid="download" disabled={text === ''} onClick={() => download(text, DOWNLOAD_NAME, 'image/svg+xml')}>
            ⬇ Baixar SVG
          </button>
          <button type="button" data-testid="copy-css" disabled={extractCss(text) === ''} onClick={async () => say((await copy(extractCss(text))) ? 'CSS copiado' : 'Não consegui copiar')}>
            ⧉ Copiar CSS
          </button>
        </div>
      </header>

      <div className="projectbar">
        <input className="project-name" aria-label="Nome do projeto" data-testid="project-name" value={project.name} maxLength={120} onChange={(e) => dispatch({ type: 'rename', name: e.target.value })} onBlur={() => project.name.trim() === '' && dispatch({ type: 'rename', name: DEFAULT_NAME })} />
        <span className="save-status" data-testid="save-status" data-state={saveStatus} role="status">
          {STATUS_TEXT[saveStatus]}
        </span>
        <span className="toolbar">
          <button type="button" data-testid="projects-open" onClick={() => void openDialog()}>📁 Projetos</button>
          <button type="button" data-testid="project-export" disabled={project.frames.length === 0} onClick={() => download(exportProject(project), fileNameFor(project.name), 'application/json')}>
            Exportar projeto
          </button>
          <label className="button" htmlFor="import-file">
            Abrir arquivo…
          </label>
          <input
            id="import-file"
            type="file"
            accept=".json,application/json"
            data-testid="project-import"
            onChange={(e) => {
              void importFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </span>
      </div>

      <div className="workspace">
        <section className="stage" aria-label="Cena">
          {onion && paused && selected && <Onion prev={project.frames[selectedIndex - 1]} next={project.frames[selectedIndex + 1]} opacity={onionOpacity} />}
          <Scene ref={scene} svg={previewText} paused={paused} timing={{ duration, delay: project.settings.delay, direction: project.settings.direction }} onInvalid={setInvalid} />
          {invalid && (
            <p className="stage-note error" role="alert" data-testid="invalid">
              O texto do editor não é um SVG válido
            </p>
          )}
          {reduced && (
            <p className="stage-note" data-testid="reduced-motion">
              Seu sistema pede menos movimento: a prévia começa pausada. O arquivo gerado desliga a animação para quem tem essa preferência
            </p>
          )}
          <button type="button" className="play" data-testid="play-toggle" aria-pressed={!paused} disabled={text === ''} onClick={() => setPaused((p) => !p)} title="Tocar ou pausar (espaço)">
            {paused ? '▶ Tocar' : '⏸ Pausar'}
          </button>
          <button type="button" className="onion-toggle" data-testid="onion-toggle" aria-pressed={onion} disabled={!selected} onClick={() => setOnion((o) => !o)} title="Mostra o quadro anterior (vermelho) e o seguinte (azul) esmaecidos, com a animação pausada">
            🧅 Cascas de cebola
          </button>
          {onion && (
            <label className="onion-opacity">
              Intensidade
              <input type="range" min="10" max="100" step="5" value={Math.round(onionOpacity * 100)} data-testid="onion-opacity" onChange={(e) => setOnionOpacity(Number(e.target.value) / 100)} />
            </label>
          )}
        </section>
        <Settings settings={project.settings} onChange={changeSettings} />
      </div>

      <Timeline
        items={project.frames}
        positions={timing.positions}
        weights={weights}
        hold={project.settings.hold}
        duration={duration}
        selectedId={selectedId}
        paused={paused}
        getProgress={getProgress}
        onSelectFrame={(i) => {
          setSelectedId(project.frames[i].id)
          seek(timing.positions[i] / 100)
        }}
        onWeight={setWeight}
        onHold={(hold, coalesce) => changeSettings({ hold }, coalesce)}
        onSeek={seek}
        onStep={step}
        onTogglePlay={() => setPaused((p) => !p)}
      />

      <div className="panels">
        <FramePanel
          item={selected}
          index={selectedIndex}
          count={project.frames.length}
          seconds={selectedIndex >= 0 && selectedIndex < weights.length - 1 ? (weights[selectedIndex] / weights.reduce((a, b) => a + b, 0)) * duration : 0}
          onWeight={(weight) => selected && dispatch({ type: 'frame', id: selected.id, patch: { weight }, coalesce: true })}
          onEasing={(easing, coalesce) => selected && dispatch({ type: 'frame', id: selected.id, patch: { easing }, coalesce })}
        />
        <TracksPanel tracks={result.tracks} disabled={project.settings.disabledTracks} onToggle={toggleTracks} />
      </div>

      <FrameStrip items={project.frames} selectedId={selectedId} onSelect={setSelectedId} onRemove={remove} onMove={(from, to) => dispatch({ type: 'move', from, to })} onFiles={(f) => void addFiles(f)} />

      <Warnings notices={notices} onPick={pick} />

      <section className="code" aria-label="SVG gerado">
        <div className="code-head">
          <h2>SVG gerado</h2>
          <span className="size" data-testid="size" title="Tamanho do texto que o editor mostra, o mesmo que o botão de baixar entrega">
            {formatBytes(new TextEncoder().encode(text).length)}
          </span>
          {edited !== null && (
            <span className="edited" data-testid="edited">
              editado à mão: mudanças nos quadros só aparecem depois de restaurar
              <button type="button" data-testid="restore" onClick={() => setEdited(null)}>
                Restaurar
              </button>
            </span>
          )}
        </div>
        <CodeEditor ref={editor} value={text} onChange={(v) => setEdited(v === result.svg ? null : v)} />
      </section>

      {dialog && (
        <ProjectsDialog
          projects={dialog}
          currentId={projectId}
          onClose={() => setDialog(null)}
          onOpen={(id) => {
            const chosen = dialog.find((p) => p.id === id)
            const r = chosen && importProject(chosen.data)
            if (r && r.ok) {
              load(r.project, id)
              setDialog(null)
            }
          }}
          onDelete={async (id) => {
            try {
              await deleteProject(id)
            } catch {
              return
            }
            if (id === projectId) load({ ...initialProject, name: DEFAULT_NAME }, null)
            setDialog(await listProjects())
          }}
          onNew={() => {
            load({ ...initialProject }, null)
            setDialog(null)
          }}
        />
      )}

      <p className="toast" data-testid="toast" role="status" aria-live="polite">
        {toast}
      </p>
      {dragging && <div className="drop-overlay">Solte os SVGs aqui</div>}
    </div>
  )
}
