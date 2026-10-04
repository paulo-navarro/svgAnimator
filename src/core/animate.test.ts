import { describe, expect, it } from 'vitest'
import { buildAnimation } from './animate.ts'
import type { Frame, SvgNode } from './types.ts'

const el = (tag: string, attrs: Record<string, string> = {}, children: SvgNode[] = []): SvgNode => ({ tag, attrs, children })
const frame = (name: string, ...children: SvgNode[]): Frame => ({ name, root: el('svg', { viewBox: '0 0 100 100', id: 'svg1' }, children) })
const rect = (attrs: Record<string, string>) => el('rect', { id: 'r', width: '10', height: '10', ...attrs })

const codes = (r: ReturnType<typeof buildAnimation>) => r.warnings.map((w) => w.code)

describe('buildAnimation', () => {
  it('com menos de 2 quadros não anima e diz por quê', () => {
    const r = buildAnimation([frame('a', rect({ x: '0' }))])
    expect(r.css).toBe('')
    expect(codes(r)).toEqual(['too-few-frames'])
    expect(buildAnimation([]).svg).toBe('')
  })

  it('anima só o que muda entre os quadros', () => {
    const r = buildAnimation([
      frame('a', rect({ x: '0', y: '5', style: 'fill:#ff0000' })),
      frame('b', rect({ x: '40', y: '5', style: 'fill:#ff0000' })),
    ])
    expect(r.tracks.map((t) => `${t.id}.${t.property}`)).toEqual(['r.x'])
    expect(r.css).toContain('x: 0px;')
    expect(r.css).toContain('x: 40px;')
    expect(r.css).not.toContain('fill')
  })

  it('quadro sem transform no meio não desalinha os keyframes (bug 2 do código de 2021)', () => {
    const r = buildAnimation([
      frame('a', rect({ transform: 'translate(0,0)' })),
      frame('b', rect({})),
      frame('c', rect({ transform: 'translate(60,0)' })),
    ])
    expect(r.css).toMatch(/0% \{\n\s+transform: translate\(0px, 0px\);/)
    expect(r.css).toMatch(/50% \{\n\s+transform: none;/)
    expect(r.css).toMatch(/100% \{\n\s+transform: translate\(60px, 0px\);/)
    expect(codes(r)).toEqual([])
  })

  it('cada key fica na posição do quadro: elemento ausente no meio não some da lista', () => {
    const r = buildAnimation([frame('a', rect({ x: '0' })), frame('b'), frame('c', rect({ x: '90' }))])
    const track = r.tracks.find((t) => t.property === 'x')!
    expect(track.keys).toEqual([
      { frame: 0, value: '0' },
      { frame: 1, value: undefined },
      { frame: 2, value: '90' },
    ])
    expect(codes(r)).toContain('missing-in-frame')
    // Sem valor no quadro 2, não há keyframe de 50%: o navegador interpola entre os vizinhos.
    expect(r.css).not.toContain('50%')
  })

  it('rotate com espaço e com vírgula dão a mesma animação (bug 5)', () => {
    const a = buildAnimation([frame('a', rect({ transform: 'rotate(0 50 50)' })), frame('b', rect({ transform: 'rotate(90 50 50)' }))])
    const b = buildAnimation([frame('a', rect({ transform: 'rotate(0,50,50)' })), frame('b', rect({ transform: 'rotate(90,50,50)' }))])
    expect(a.css.replace(/svganim-[0-9a-f]{8}/g, 'X')).toBe(b.css.replace(/svganim-[0-9a-f]{8}/g, 'X'))
    expect(a.css).toContain('transform: translate(50px, 50px) rotate(0deg) translate(-50px, -50px);')
    expect(a.css).toContain('transform-box: view-box;')
    expect(a.css).toContain('transform-origin: 0 0;')
  })

  it('rotate de 0 a 360 continua função, então dá a volta inteira', () => {
    const r = buildAnimation([frame('a', rect({ transform: 'rotate(0)' })), frame('b', rect({ transform: 'rotate(360)' }))])
    expect(r.css).toContain('rotate(360deg)')
    expect(r.css).not.toContain('matrix')
  })

  it('funções diferentes entre quadros viram matriz, com aviso', () => {
    const r = buildAnimation([frame('a', rect({ transform: 'translate(10,0)' })), frame('b', rect({ transform: 'rotate(90)' }))])
    expect(r.css).toContain('matrix(')
    expect(codes(r)).toContain('transform-as-matrix')
  })

  it('mantém fill:none e escreve geometria com unidade (o de 2021 perdia o fill:none)', () => {
    const r = buildAnimation([
      frame('a', el('circle', { id: 'c', cx: '10', style: 'fill:none;stroke:#FF0000' })),
      frame('b', el('circle', { id: 'c', cx: '20', style: 'fill:#00ff00;stroke:#ff0000' })),
    ])
    expect(r.css).toMatch(/fill: none;/)
    expect(r.css).toMatch(/cx: 10px;/)
    expect(r.tracks.map((t) => t.property)).toEqual(['fill', 'cx'])
  })

  it('casa por id, não pela posição: ordem diferente na árvore não atrapalha', () => {
    const r = buildAnimation([
      frame('a', el('circle', { id: 'p', cx: '1' }), el('circle', { id: 'q', cx: '100' })),
      frame('b', el('circle', { id: 'q', cx: '200' }), el('circle', { id: 'p', cx: '2' })),
    ])
    const p = r.tracks.find((t) => t.id === 'p')!
    const q = r.tracks.find((t) => t.id === 'q')!
    expect(p.keys.map((k) => k.value)).toEqual(['1', '2'])
    expect(q.keys.map((k) => k.value)).toEqual(['100', '200'])
  })

  it('id repetido dentro de um quadro: vale o primeiro, e avisa', () => {
    const r = buildAnimation([
      frame('a', rect({ x: '0' }), rect({ x: '999' })),
      frame('b', rect({ x: '10' })),
    ])
    expect(r.tracks[0].keys.map((k) => k.value)).toEqual(['0', '10'])
    expect(codes(r)).toContain('duplicate-id')
  })

  it('avisa do que não anima: sem id, e só nos quadros de depois', () => {
    const r = buildAnimation([
      frame('a', rect({ x: '0' }), el('rect', { width: '1' })),
      frame('b', rect({ x: '5' }), el('circle', { id: 'novo', cx: '1' })),
    ])
    expect(codes(r)).toEqual(expect.arrayContaining(['no-id', 'only-in-later-frames']))
    expect(r.tracks.map((t) => t.id)).toEqual(['r'])
  })

  it('M L L Z e m l l z não geram aviso: Chromium e Firefox interpolam os dois', () => {
    const r = buildAnimation([
      frame('a', el('path', { id: 'p', d: 'M 0 0 L 10 10 Z' })),
      frame('b', el('path', { id: 'p', d: 'm 0 0 l 10 10 z' })),
    ])
    expect(codes(r)).not.toContain('path-mismatch')
  })

  it('transform inválido é ignorado com aviso, e não estraga o resto', () => {
    const r = buildAnimation([frame('a', rect({ transform: 'rotate(1,2)', x: '0' })), frame('b', rect({ transform: 'rotate(5)', x: '9' }))])
    expect(codes(r)).toContain('invalid-transform')
    expect(r.tracks.map((t) => t.property)).toEqual(['x'])
  })

  it('opções entram na regra animation', () => {
    const r = buildAnimation([frame('a', rect({ x: '0' })), frame('b', rect({ x: '9' }))], { duration: 2.5, delay: 0.5, iterationCount: 3, direction: 'alternate', timing: 'linear' })
    expect(r.css).toMatch(/animation: svganim-[0-9a-f]{8}-0 2\.5s linear 0\.5s 3 alternate;/)
  })

  it('quatro quadros ficam a 0, 33.3333, 66.6667 e 100%', () => {
    const r = buildAnimation([0, 1, 2, 3].map((i) => frame(String(i), rect({ x: String(i * 10) }))))
    expect(r.css).toMatch(/\n {2}0% \{/)
    expect(r.css).toMatch(/\n {2}33\.3333% \{/)
    expect(r.css).toMatch(/\n {2}66\.6667% \{/)
    expect(r.css).toMatch(/\n {2}100% \{/)
  })

  it('o resultado é o primeiro quadro com a classe na raiz e o <style> dentro, sem script', () => {
    const r = buildAnimation([frame('a', rect({ x: '0' })), frame('b', rect({ x: '9' }))])
    const cls = /class="(svganim-[0-9a-f]{8})"/.exec(r.svg)?.[1]
    expect(cls).toBeDefined()
    expect(r.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(r.svg).toContain(`<style>\n    .${cls} #r {`)
    expect(r.svg).toContain('\n  </style>\n</svg>')
    expect(r.svg).not.toMatch(/<script/i)
  })

  it('a classe do projeto se soma à que a raiz já tinha', () => {
    const a = frame('a', rect({ x: '0' }))
    a.root.attrs.class = 'meu'
    const r = buildAnimation([a, frame('b', rect({ x: '9' }))])
    expect(r.svg).toMatch(/class="meu svganim-[0-9a-f]{8}"/)
  })

  it('é determinístico, e dois projetos diferentes não dividem classe nem @keyframes', () => {
    const a = [frame('a', rect({ x: '0' })), frame('b', rect({ x: '9' }))]
    const b = [frame('a', rect({ x: '0' })), frame('b', rect({ x: '8' }))]
    expect(buildAnimation(a).svg).toBe(buildAnimation(a).svg)
    const ca = /svganim-[0-9a-f]{8}/.exec(buildAnimation(a).css)![0]
    const cb = /svganim-[0-9a-f]{8}/.exec(buildAnimation(b).css)![0]
    expect(ca).not.toBe(cb)
  })

  it('sem nada que mude, devolve o quadro sem <style>', () => {
    const r = buildAnimation([frame('a', rect({ x: '1' })), frame('b', rect({ x: '1' }))])
    expect(r.css).toBe('')
    expect(r.svg).not.toContain('<style')
  })

  it('escapa id com caractere especial no seletor', () => {
    const r = buildAnimation([frame('a', el('rect', { id: 'a:b', x: '0' })), frame('b', el('rect', { id: 'a:b', x: '5' }))])
    expect(r.css).toContain('#a\\:b {')
  })

  describe('tempo', () => {
    const three = () => [frame('a', rect({ x: '0' })), frame('b', rect({ x: '30' })), frame('c', rect({ x: '60' }))]
    const pcts = (css: string) => [...css.matchAll(/^ {2}([\d.]+)% \{/gm)].map((m) => Number(m[1]))

    it('os pesos dos trechos mandam nos percentuais', () => {
      const r = buildAnimation(three(), { frames: [{ weight: 3 }, { weight: 1 }, { weight: 1 }] })
      expect(pcts(r.css)).toEqual([0, 75, 100])
    })

    it('a espera do fim repete o último quadro a 100%', () => {
      const r = buildAnimation(three(), { hold: 2 })
      expect(pcts(r.css)).toEqual([0, 25, 50, 100])
      expect(r.css).toMatch(/50% \{\n\s+x: 60px;\n\s+\}\n\s+100% \{\n\s+x: 60px;/)
    })

    it('sem pesos nem espera, sai igual ao de antes', () => {
      expect(pcts(buildAnimation(three()).css)).toEqual([0, 50, 100])
    })
  })

  describe('easing por trecho', () => {
    const three = () => [frame('a', rect({ x: '0' })), frame('b', rect({ x: '30' })), frame('c', rect({ x: '60' }))]

    it('vai como animation-timing-function no keyframe em que o trecho começa', () => {
      const r = buildAnimation(three(), { frames: [{ weight: 1, easing: 'ease-out' }, { weight: 1, easing: 'cubic-bezier(0.4,0,0.2,1)' }, { weight: 1 }] })
      expect(r.css).toMatch(/0% \{\n\s+x: 0px;\n\s+animation-timing-function: ease-out;/)
      expect(r.css).toMatch(/50% \{\n\s+x: 30px;\n\s+animation-timing-function: cubic-bezier\(0\.4, 0, 0\.2, 1\);/)
      // O último quadro não começa trecho: easing dele não sai.
      expect(r.css).not.toMatch(/100% \{\n\s+x: 60px;\n\s+animation-timing-function/)
    })

    it('easing inválido é descartado com aviso, e nunca chega ao CSS', () => {
      const r = buildAnimation(three(), { frames: [{ weight: 1, easing: 'ease; } body { display:none' }, { weight: 1 }, { weight: 1 }] })
      expect(r.css).not.toMatch(/display|body/)
      expect(r.css).not.toContain('animation-timing-function')
      expect(r.warnings.map((w) => w.code)).toContain('invalid-easing')
    })
  })

  describe('fill-mode', () => {
    it('sai na regra animation, e "none" não escreve nada', () => {
      const two = () => [frame('a', rect({ x: '0' })), frame('b', rect({ x: '9' }))]
      expect(buildAnimation(two(), { fill: 'both' }).css).toMatch(/infinite normal both;/)
      expect(buildAnimation(two(), { fill: 'forwards', iterationCount: 1 }).css).toMatch(/ 1 normal forwards;/)
      expect(buildAnimation(two()).css).toMatch(/infinite normal;/)
    })
  })

  describe('faixas', () => {
    it('as desligadas ficam fora do CSS mas continuam na lista, para poder religar', () => {
      const r = buildAnimation(
        [frame('a', rect({ x: '0', style: 'fill:#f00' })), frame('b', rect({ x: '9', style: 'fill:#0f0' }))],
        { disabled: ['r|fill'] },
      )
      expect(r.tracks.map((t) => `${t.id}|${t.property}`).sort()).toEqual(['r|fill', 'r|x'])
      expect(r.css).toContain('x: 0px;')
      expect(r.css).not.toContain('fill')
    })

    it('desligar todas deixa o quadro sem <style>', () => {
      const r = buildAnimation([frame('a', rect({ x: '0' })), frame('b', rect({ x: '9' }))], { disabled: ['r|x'] })
      expect(r.css).toBe('')
      expect(r.svg).not.toContain('<style')
    })
  })

  describe('casar por posição', () => {
    const noId = (attrs: Record<string, string>) => el('rect', { width: '10', height: '10', ...attrs })

    it('elementos sem id passam a animar, e ganham um id que mostra de onde vieram', () => {
      const r = buildAnimation([frame('a', noId({ x: '0' })), frame('b', noId({ x: '40' }))], { matchByPosition: true })
      expect(r.tracks.map((t) => `${t.id}.${t.property}`)).toEqual(['pos-0.x'])
      expect(r.svg).toContain('id="pos-0"')
      expect(r.css).toContain('#pos-0 {')
      expect(r.warnings.map((w) => w.code)).toContain('position-matched')
      expect(r.warnings.map((w) => w.code)).not.toContain('no-id')
    })

    it('desligado (o padrão), continua sem animar e avisando', () => {
      const r = buildAnimation([frame('a', noId({ x: '0' })), frame('b', noId({ x: '40' }))])
      expect(r.tracks).toEqual([])
      expect(r.warnings.map((w) => w.code)).toContain('no-id')
    })

    it('elementos com id não mudam; o caminho conta todos os irmãos', () => {
      const r = buildAnimation(
        [frame('a', el('g', { id: 'g' }, [noId({ x: '1' })]), noId({ x: '5' })), frame('b', el('g', { id: 'g' }, [noId({ x: '2' })]), noId({ x: '6' }))],
        { matchByPosition: true },
      )
      expect(r.tracks.map((t) => `${t.id}.${t.property}`).sort()).toEqual(['pos-0-0.x', 'pos-1.x'])
    })

    it('não colide com um id que já existe', () => {
      const r = buildAnimation([frame('a', el('rect', { id: 'pos-1', x: '0' }), noId({ x: '0' })), frame('b', el('rect', { id: 'pos-1', x: '9' }), noId({ x: '9' }))], { matchByPosition: true })
      const ids = [...r.svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
      expect(new Set(ids).size).toBe(ids.length)
    })

    it('estrutura diferente entre quadros casa o errado, e os avisos de ausência aparecem', () => {
      const r = buildAnimation([frame('a', noId({ x: '0' })), frame('b', el('circle', { id: 'novo' }), noId({ x: '0' }))], { matchByPosition: true })
      expect(r.warnings.map((w) => w.code)).toEqual(expect.arrayContaining(['position-matched', 'only-in-later-frames']))
    })
  })

  describe('path: estruturas diferentes (CSS nativo)', () => {
    const tri = 'M 10 10 L 90 10 L 50 90 Z'
    const round = 'M 50 10 C 90 10, 90 90, 50 90 C 10 90, 10 10, 50 10 Z'
    const two = () => [frame('a', el('path', { id: 'p', d: tri })), frame('b', el('path', { id: 'p', d: round }))]

    it('o app interpola o que o navegador não interpola: passos só de `d`, lineares, e um aviso', () => {
      const r = buildAnimation(two(), { morphSteps: 4, timing: 'linear' })
      expect(codes(r)).toContain('path-morphed')
      expect(codes(r)).not.toContain('path-mismatch')
      const steps = [...r.css.matchAll(/^ {2}(25|50|75)% \{\n {4}d: path\('M[^']+'\);\n {4}animation-timing-function: linear;/gm)]
      expect(steps.map((m) => m[1])).toEqual(['25', '50', '75'])
      // As pontas continuam sendo os paths do desenho.
      expect(r.css).toContain(`d: path('${tri}');`)
      expect(r.css).toContain(`d: path('${round}');`)
    })

    it('mesma estrutura: nenhum passo, o navegador faz sozinho', () => {
      const r = buildAnimation([frame('a', el('path', { id: 'p', d: tri })), frame('b', el('path', { id: 'p', d: 'M 20 20 L 80 20 L 50 70 Z' }))], { morphSteps: 4 })
      expect(r.css.match(/d: path/g)).toHaveLength(2)
      expect(codes(r)).not.toContain('path-morphed')
    })

    it('com o morph desligado, avisa que a forma troca de uma vez', () => {
      const r = buildAnimation(two(), { morph: false })
      expect(codes(r)).toContain('path-mismatch')
      expect(r.css.match(/d: path/g)).toHaveLength(2)
    })

    it('path que não dá para ler: avisa, e o resto da animação segue', () => {
      const r = buildAnimation([frame('a', el('path', { id: 'p', d: 'lixo', style: 'fill:#f00' })), frame('b', el('path', { id: 'p', d: tri, style: 'fill:#0f0' }))])
      expect(codes(r)).toContain('path-mismatch')
      expect(r.css).toContain('fill: #f00;')
    })

    it('o número de passos é o pedido', () => {
      const r = buildAnimation(two(), { morphSteps: 8, timing: 'linear' })
      expect(r.css.match(/animation-timing-function: linear;/g)).toHaveLength(7)
    })

    it('os passos seguem o easing do trecho', () => {
      const linear = buildAnimation(two(), { morphSteps: 4, timing: 'linear' })
      const eased = buildAnimation(two(), { morphSteps: 4, frames: [{ weight: 1, easing: 'ease-in' }, { weight: 1 }] })
      const first = (css: string) => Number(/^ {2}([\d.]+)% \{\n {4}d: path\('M[^']+'\);\n {4}animation-timing-function: linear/m.exec(css)![1])
      expect(first(linear.css)).toBe(25)
      expect(first(eased.css)).toBeGreaterThan(25)
    })
  })

  describe('path: flipbook', () => {
    const line = (x: number) => el('path', { id: 'p', d: `M 0 0 L ${x} 0`, style: 'fill:#000' })
    const two = () => [frame('a', line(40)), frame('b', line(80))]

    it('cada passo vira um elemento, escondido, logo depois do original', () => {
      const r = buildAnimation(two(), { pathMode: 'flipbook', morphSteps: 4, timing: 'linear' })
      const ids = [...r.svg.matchAll(/<path id="([^"]+)"/g)].map((m) => m[1])
      expect(ids).toEqual(['p', 'p__fb1', 'p__fb2', 'p__fb3', 'p__fb4'])
      expect(r.svg.match(/visibility="hidden"/g)).toHaveLength(4) // o original não é escondido
      expect(r.svg).toContain('<path id="p__fb2" d="M 0 0 L 60 0"')
      expect(r.svg).toContain('<path id="p" d="M 0 0 L 40 0"')
    })

    it('o CSS liga cada elemento na sua fatia e não usa `d` nem SMIL nem script', () => {
      const r = buildAnimation(two(), { pathMode: 'flipbook', morphSteps: 4, timing: 'linear' })
      expect(r.css).not.toMatch(/\bd: path/)
      expect(r.css).not.toContain('@supports')
      expect(r.svg).not.toMatch(/<script|<animate|<set /)
      expect((r.css.match(/@keyframes/g) ?? []).length).toBe(5 + 0) // um por passo (o fill não muda)
      expect(r.css).toMatch(/\.svganim-[0-9a-f]{8} #p__fb2 \{\n {2}animation: svganim-[0-9a-f]{8}-0-f2 1s linear 0s infinite normal;/)
    })

    it('as outras propriedades do elemento continuam animando, em todas as cópias', () => {
      const withFill = () => [frame('a', el('path', { id: 'p', d: 'M 0 0 L 40 0', style: 'fill:#f00' })), frame('b', el('path', { id: 'p', d: 'M 0 0 L 80 0', style: 'fill:#0f0' }))]
      const r = buildAnimation(withFill(), { pathMode: 'flipbook', morphSteps: 3, timing: 'linear' })
      const name = /@keyframes (svganim-[0-9a-f]{8}-0) \{/.exec(r.css)![1]
      expect(r.css).toContain('fill: #f00;')
      // Uma regra com todos os elementos para a animação principal...
      expect(r.css).toMatch(new RegExp(`#p, \\.svganim-[0-9a-f]{8} #p__fb1, \\.svganim-[0-9a-f]{8} #p__fb2, \\.svganim-[0-9a-f]{8} #p__fb3 \\{\\n {2}animation: ${name} 1s linear`))
      // ...e cada cópia soma a sua fatia à principal.
      expect(r.css).toMatch(new RegExp(`#p__fb1 \\{\\n {2}animation: ${name} [^,]+, ${name}-f1 [^;]+;`))
    })

    it('fatias na ordem do tempo, cobrindo tudo de 0 a 100%, sem buraco', () => {
      const r = buildAnimation(two(), { pathMode: 'flipbook', morphSteps: 4, timing: 'linear' })
      const starts = [...r.css.matchAll(/@keyframes [\w-]+-f(\d) \{[\s\S]*?\n {2}([\d.]+)% \{\n {4}visibility: visible;/g)].map((m) => [Number(m[1]), Number(m[2])])
      expect(starts).toEqual([[0, 0], [1, 25], [2, 50], [3, 75], [4, 100]])
    })

    it('a espera do fim estica a última fatia até 100%', () => {
      const r = buildAnimation(two(), { pathMode: 'flipbook', morphSteps: 2, timing: 'linear', hold: 1 })
      // 1 trecho de peso 1 + espera de 1: o segundo quadro fica a 50%, e o último passo dura até 100%.
      expect(r.css).toMatch(/@keyframes [\w-]+-f2 \{\n {2}0% \{\n {4}visibility: hidden;\n {2}\}\n {2}49\.999% \{[\s\S]*?\n {2}50% \{\n {4}visibility: visible;\n {2}\}\n {2}100% \{\n {4}visibility: visible;/)
    })

    it('respeita a direção e o fill-mode do projeto em todos os passos', () => {
      const r = buildAnimation(two(), { pathMode: 'flipbook', morphSteps: 2, direction: 'reverse', fill: 'both', iterationCount: 2 })
      const rules = [...r.css.matchAll(/animation: [^;]+;/g)].map((m) => m[0]).filter((x) => x !== 'animation: none;')
      expect(rules.length).toBeGreaterThan(2)
      expect(rules.every((x) => x.includes(' 2 reverse both'))).toBe(true)
    })

    it('elemento sem `d` no primeiro quadro não vira flipbook, com o resto intacto', () => {
      const r = buildAnimation([frame('a', el('path', { id: 'p', style: 'fill:#f00' })), frame('b', el('path', { id: 'p', d: 'M 0 0 L 9 0', style: 'fill:#0f0' }))], { pathMode: 'flipbook' })
      expect(r.svg).not.toContain('__fb')
      expect(r.css).toContain('fill: #f00;')
    })

    it('passa de 300 cópias: reduz os passos e avisa', () => {
      const r = buildAnimation([frame('a', line(10)), frame('b', line(20)), frame('c', line(30))], { pathMode: 'flipbook', morphSteps: 300 })
      expect(codes(r)).toContain('flipbook-clamped')
      expect((r.svg.match(/<path /g) ?? []).length).toBeLessThanOrEqual(300)
    })

    it('estruturas diferentes também viram flipbook, pelo flubber', () => {
      const r = buildAnimation([frame('a', el('path', { id: 'p', d: 'M 10 10 L 90 10 L 50 90 Z' })), frame('b', el('path', { id: 'p', d: 'M 50 10 C 90 10, 90 90, 50 90 C 10 90, 10 10, 50 10 Z' }))], { pathMode: 'flipbook', morphSteps: 5 })
      expect((r.svg.match(/<path /g) ?? []).length).toBe(6)
      expect(codes(r)).not.toContain('path-mismatch')
    })
  })

  describe('path: CSS com reserva', () => {
    const two = () => [frame('a', el('path', { id: 'p', d: 'M 0 0 L 40 0', style: 'fill:#f00' })), frame('b', el('path', { id: 'p', d: 'M 0 0 L 80 0', style: 'fill:#0f0' }))]

    it('o `d` nativo dentro de @supports e o flipbook fora dele', () => {
      const r = buildAnimation(two(), { pathMode: 'fallback', morphSteps: 3, timing: 'linear' })
      expect(r.css).toContain("@supports (d: path('M 0 0')) {")
      expect(r.css).toContain("@supports not (d: path('M 0 0')) {")
      const [native, flip] = r.css.split("@supports not (d: path('M 0 0')) {")
      expect(native).toMatch(/@supports \(d: path\('M 0 0'\)\) \{\n {2}[^}]*#p \{\n {4}animation: [^,]+, [\w-]+-d /)
      expect(flip).toMatch(/#p__fb2 \{/)
      // O keyframe nativo tem `d`; os do flipbook, só `visibility`.
      expect(r.css).toMatch(/@keyframes [\w-]+-0-d \{[\s\S]*?d: path\('M 0 0 L 40 0'\)/)
      expect(r.css).not.toMatch(/@keyframes [\w-]+-0 \{[^@]*\bd: path/)
    })

    it('os elementos do flipbook existem no SVG, escondidos', () => {
      const r = buildAnimation(two(), { pathMode: 'fallback', morphSteps: 3 })
      expect(r.svg.match(/visibility="hidden"/g)).toHaveLength(3)
    })

    it('a animação das outras propriedades vale nos dois caminhos (fica fora do @supports)', () => {
      const r = buildAnimation(two(), { pathMode: 'fallback', morphSteps: 2 })
      const outside = r.css.split('@supports')[0]
      expect(outside).toMatch(/animation: svganim-[0-9a-f]{8}-0 /)
    })
  })

  describe('movimento reduzido e saída compacta', () => {
    const two = () => [frame('a', rect({ x: '0' })), frame('b', rect({ x: '9' }))]

    it('por padrão, um @media desliga as animações', () => {
      const r = buildAnimation(two())
      expect(r.css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n {2}\.svganim-[0-9a-f]{8} #r \{\n {4}animation: none;/)
    })

    it('no flipbook, lista todos os elementos, inclusive as cópias', () => {
      const line = (x: number) => el('path', { id: 'p', d: `M 0 0 L ${x} 0` })
      const r = buildAnimation([frame('a', line(1)), frame('b', line(2))], { pathMode: 'flipbook', morphSteps: 3 })
      const media = r.css.slice(r.css.indexOf('@media'))
      expect(media).toContain('#p__fb1')
      expect(media).toContain('#p__fb2')
    })

    it('dá para desligar', () => {
      expect(buildAnimation(two(), { reducedMotion: false }).css).not.toContain('@media')
    })

    it('sem animação, sem @media', () => {
      expect(buildAnimation([frame('a', rect({ x: '1' })), frame('b', rect({ x: '1' }))]).css).toBe('')
    })

    it('compacto: uma linha, menor, e as mesmas regras', () => {
      const normal = buildAnimation(two(), { timing: 'linear' })
      const compact = buildAnimation(two(), { timing: 'linear', compact: true })
      expect(compact.css).not.toContain('\n')
      expect(compact.bytes).toBeLessThan(normal.bytes)
      expect(compact.css).toContain('@keyframes')
      expect(compact.css).toContain('0%{x:0px}')
      expect(compact.css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{/)
      // Tirando o espaço (e o último `;` de cada bloco, que o CSS dispensa), é o mesmo CSS.
      expect(compact.css.replace(/\s/g, '')).toBe(normal.css.replace(/\s/g, '').replace(/;}/g, '}'))
    })

    it('compacto não junta o que precisa de espaço (not (...), listas de animação)', () => {
      const line = (x: number) => el('path', { id: 'p', d: `M 0 0 L ${x} 0`, style: `fill:#${x > 1 ? '0f0' : 'f00'}` })
      const r = buildAnimation([frame('a', line(1)), frame('b', line(2))], { pathMode: 'fallback', morphSteps: 2, compact: true })
      expect(r.css).toContain("@supports not (d:path('M 0 0'))")
      expect(r.css).toMatch(/animation:[\w-]+ 1s ease 0s infinite normal,[\w-]+-f1 /)
    })
  })

  describe('tamanho e propriedades novas', () => {
    it('informa o tamanho do SVG e avisa quando passa de 200 KB', () => {
      const small = buildAnimation([frame('a', rect({ x: '0' })), frame('b', rect({ x: '9' }))])
      expect(small.bytes).toBe(new TextEncoder().encode(small.svg).length)
      expect(codes(small)).not.toContain('large-output')

      const heavy = (x: number) => el('path', { id: 'p', d: `M 0 0 ${Array.from({ length: 400 }, (_, i) => `L ${i} ${i % 7 + x}`).join(' ')} Z` })
      const big = buildAnimation([frame('a', heavy(0)), frame('b', heavy(5))], { pathMode: 'flipbook', morphSteps: 60 })
      expect(big.bytes).toBeGreaterThan(200 * 1024)
      expect(codes(big)).toContain('large-output')
    })

    it('r, width, height e stop-color entram, com unidade onde é medida', () => {
      const r = buildAnimation([
        frame('a', el('circle', { id: 'c', r: '5' }), el('rect', { id: 'q', width: '10', height: '10' }), el('stop', { id: 's', style: 'stop-color:#ff0000' })),
        frame('b', el('circle', { id: 'c', r: '25' }), el('rect', { id: 'q', width: '50', height: '20' }), el('stop', { id: 's', style: 'stop-color:#0000ff' })),
      ])
      expect(r.tracks.map((t) => `${t.id}.${t.property}`).sort()).toEqual(['c.r', 'q.height', 'q.width', 's.stop-color'])
      expect(r.css).toContain('r: 5px;')
      expect(r.css).toContain('width: 50px;')
      expect(r.css).toContain('stop-color: #0000ff;')
    })

    it('x1, y1, x2, y2 de <line> não existem em CSS: não viram faixa', () => {
      const r = buildAnimation([frame('a', el('line', { id: 'l', x1: '0', x2: '10' })), frame('b', el('line', { id: 'l', x1: '5', x2: '20' }))])
      expect(r.tracks).toEqual([])
    })
  })
})

