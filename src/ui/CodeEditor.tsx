import { html } from '@codemirror/lang-html'
import { EditorSelection } from '@codemirror/state'
import { oneDark } from '@codemirror/theme-one-dark'
import { EditorView } from '@codemirror/view'
import { basicSetup } from 'codemirror'
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react'

export interface EditorHandle {
  /** Seleciona a primeira ocorrência do texto e rola até ela. `false` se não achou. */
  reveal: (needle: string) => boolean
}

interface Props {
  value: string
  onChange: (value: string) => void
  ref?: Ref<EditorHandle>
}

export function CodeEditor({ value, onChange, ref }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      doc: value,
      extensions: [
        basicSetup,
        html(),
        oneDark,
        EditorView.lineWrapping,
        EditorView.theme({ '&': { height: '100%' }, '.cm-scroller': { overflow: 'auto', fontSize: '13px' } }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChangeRef.current(u.state.doc.toString())
        }),
      ],
    })
    view.current = v
    return () => v.destroy()
    // O editor nasce uma vez; o valor de fora entra pelo efeito abaixo.
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const v = view.current
    if (v && v.state.doc.toString() !== value) v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } })
  }, [value])

  useImperativeHandle(ref, () => ({
    reveal(needle) {
      const v = view.current
      if (!v) return false
      const at = v.state.doc.toString().indexOf(needle)
      if (at < 0) return false
      v.dispatch({ selection: EditorSelection.range(at, at + needle.length), effects: EditorView.scrollIntoView(at, { y: 'center' }) })
      v.focus()
      return true
    },
  }))

  return <div ref={host} className="editor" data-testid="editor" />
}
