import { serialize } from '../core/index.ts'
import type { FrameItem } from '../app/project.ts'
import { useBlobUrl } from './useBlobUrl.ts'

function Ghost({ item, side, opacity }: { item: FrameItem | undefined; side: 'prev' | 'next'; opacity: number }) {
  const url = useBlobUrl(item ? serialize(item.frame.root) : '')
  return url ? <img className={`onion-${side}`} data-testid={`onion-${side}`} src={url} alt="" draggable={false} style={{ opacity }} /> : null
}

/**
 * Os filtros que pintam cada quadro vizinho de uma cor só: mantêm a forma (o canal alfa) e
 * trocam o resto por vermelho ou azul. O tom que sai do desenho original não serve: um
 * traço branco ou um azul escuro ficavam quase invisíveis sobre o fundo preto.
 */
function Tints() {
  const matrix = (r: number, g: number, b: number) => `0 0 0 0 ${r}  0 0 0 0 ${g}  0 0 0 0 ${b}  0 0 0 1 0`
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden focusable="false">
      <filter id="svganim-onion-prev" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={matrix(1, 0.3, 0.3)} />
      </filter>
      <filter id="svganim-onion-next" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={matrix(0.3, 0.64, 1)} />
      </filter>
    </svg>
  )
}

/** Os quadros vizinhos ao escolhido, atrás da cena, como o papel manteiga da animação tradicional. */
export function Onion({ prev, next, opacity }: { prev?: FrameItem; next?: FrameItem; opacity: number }) {
  return (
    <div className="onion" aria-hidden>
      <Tints />
      <Ghost item={prev} side="prev" opacity={opacity} />
      <Ghost item={next} side="next" opacity={opacity} />
    </div>
  )
}
