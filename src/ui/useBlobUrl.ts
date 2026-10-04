import { useEffect, useState } from 'react'

/** Uma URL de blob para um texto, revogada quando o texto muda ou o componente sai. */
export function useBlobUrl(text: string, type = 'image/svg+xml'): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    if (text === '') {
      setUrl(null)
      return
    }
    const next = URL.createObjectURL(new Blob([text], { type }))
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [text, type])

  return url
}
