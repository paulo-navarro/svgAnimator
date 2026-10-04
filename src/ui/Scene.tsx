import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import type { Direction } from '../core/index.ts'
import { progressToTime } from '../app/timeline.ts'
import { useBlobUrl } from './useBlobUrl.ts'

export interface SceneHandle {
  /** Onde a animação está no percurso (0 a 1, já contando a direção), ou `null` se ainda não começou. */
  progress: () => number | null
  /** Pausa e leva a animação ao ponto `q` (0 a 1) do percurso. */
  seek: (q: number) => void
}

interface Props {
  /** O SVG que toca: exatamente o texto que o editor mostra e o botão de baixar entrega. */
  svg: string
  paused: boolean
  timing: { duration: number; delay: number; direction: Direction }
  /** O texto não é um SVG legível (o usuário editou e quebrou). */
  onInvalid: (invalid: boolean) => void
  ref?: Ref<SceneHandle>
}

/**
 * A prévia é o SVG carregado como documento num iframe com `sandbox="allow-same-origin"`
 * e sem `allow-scripts`: nenhum script roda, nem os que o usuário escrever no editor, e o
 * app ainda alcança o documento para pausar e posicionar as animações. Trocar o texto troca
 * o documento inteiro, então não sobra CSS de uma versão anterior (bug 4 do código de 2021).
 * Ao recarregar com a animação pausada, ela volta ao ponto em que estava.
 */
export function Scene({ svg, paused, timing, onInvalid, ref }: Props) {
  const url = useBlobUrl(svg)
  const frame = useRef<HTMLIFrameElement>(null)
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const timingRef = useRef(timing)
  timingRef.current = timing
  const lastProgress = useRef(0)
  // Enquanto o iframe recarrega, o documento novo já responde com progresso 0: se a cabeça de
  // reprodução lesse isso, o ponto em que o usuário estava se perderia. Fica congelado até o `load`.
  const loading = useRef(false)
  const restore = useRef<number | null>(null)

  const animations = () => frame.current?.contentDocument?.getAnimations?.() ?? []

  const seek = (q: number) => {
    lastProgress.current = q
    if (loading.current) restore.current = q
    for (const a of animations()) {
      a.pause()
      a.currentTime = progressToTime(q, timingRef.current)
    }
  }

  useImperativeHandle(ref, () => ({
    progress() {
      if (loading.current) return lastProgress.current
      const first = animations()[0]
      const p = first?.effect?.getComputedTiming().progress
      if (typeof p !== 'number') return null
      lastProgress.current = p
      return p
    },
    seek,
  }))

  const apply = () => {
    const doc = frame.current?.contentDocument
    if (!doc) return
    const invalid = doc.getElementsByTagName('parsererror').length > 0 || doc.documentElement?.localName !== 'svg'
    onInvalid(invalid)
    if (invalid) return
    // Só o que se vê: a raiz enche a área, sem mexer no texto que o usuário baixa.
    doc.documentElement.setAttribute('width', '100%')
    doc.documentElement.setAttribute('height', '100%')
    doc.getAnimations().forEach((a) => (pausedRef.current ? a.pause() : a.play()))
  }

  // No commit em que o texto muda, antes de qualquer leitura do documento novo.
  useLayoutEffect(() => {
    loading.current = true
    restore.current = pausedRef.current && lastProgress.current > 0 ? lastProgress.current : null
  }, [url])

  const onLoad = () => {
    loading.current = false
    apply()
    if (restore.current !== null) seek(restore.current)
    restore.current = null
  }

  useEffect(apply, [paused]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!url) return <div className="scene-empty">Envie os quadros para ver a animação</div>

  return <iframe ref={frame} className="scene-frame" data-testid="scene" title="Prévia da animação" sandbox="allow-same-origin" src={url} onLoad={onLoad} />
}
