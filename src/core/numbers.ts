/** Número em texto curto e estável: sem zeros à direita, sem `-0`, no máximo 6 casas. */
export function fmt(n: number): string {
  const r = Math.round(n * 1e6) / 1e6
  return Object.is(r, -0) ? '0' : String(r)
}
