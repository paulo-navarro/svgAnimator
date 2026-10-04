import { useEffect, useState } from 'react'

interface Props {
  label: string
  value: number
  min?: number
  step?: number
  disabled?: boolean
  onChange: (value: number, coalesce: boolean) => void
  testId?: string
  /** Digitar aqui é uma alteração só no histórico (juntando as teclas seguidas). */
  coalesce?: boolean
}

/**
 * Campo numérico que aceita digitar "1." e "" no meio do caminho: só chama `onChange`
 * quando o texto vira um número válido, e volta ao valor do projeto quando ele muda de fora
 * (desfazer, por exemplo).
 */
export function NumberField({ label, value, min = 0, step = 0.1, disabled, onChange, testId, coalesce = true }: Props) {
  const [text, setText] = useState(String(value))

  useEffect(() => {
    setText((current) => (Number(current) === value ? current : String(value)))
  }, [value])

  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        disabled={disabled}
        value={text}
        data-testid={testId}
        onChange={(e) => {
          setText(e.target.value)
          const n = e.target.valueAsNumber
          if (Number.isFinite(n) && n >= min) onChange(n, coalesce)
        }}
        onBlur={() => setText(String(value))}
      />
    </label>
  )
}
