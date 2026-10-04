/** `CSS.escape`, que não existe fora do navegador. Segue o algoritmo do CSSOM. */
export function escapeIdent(value: string): string {
  let out = ''
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i)
    const ch = value[i]
    if (c === 0) out += '�'
    else if ((c >= 0x1 && c <= 0x1f) || c === 0x7f || (i === 0 && c >= 0x30 && c <= 0x39) || (i === 1 && c >= 0x30 && c <= 0x39 && value.charCodeAt(0) === 0x2d))
      out += `\\${c.toString(16)} `
    else if (i === 0 && c === 0x2d && value.length === 1) out += `\\${ch}`
    else if (c >= 0x80 || c === 0x2d || c === 0x5f || (c >= 0x30 && c <= 0x39) || (c >= 0x41 && c <= 0x5a) || (c >= 0x61 && c <= 0x7a)) out += ch
    else out += `\\${ch}`
  }
  return out
}

/** Hash curto e estável (FNV-1a, 32 bits) para nomear a classe de um projeto. */
export function hash(text: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}
