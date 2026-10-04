// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { buildAnimation } from './animate.ts'
import { FrameParseError, parseFrame, parseFrames, readTexts } from './parse.ts'
import { serialize } from './serialize.ts'
import type { SvgNode } from './types.ts'
import hostile1 from './__fixtures__/hostile-1.svg?raw'
import move1 from './__fixtures__/move-1.svg?raw'

const find = (node: SvgNode, id: string): SvgNode | undefined => {
  if (node.attrs.id === id) return node
  for (const c of node.children) {
    if (typeof c === 'string') continue
    const hit = find(c, id)
    if (hit) return hit
  }
  return undefined
}

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10">${body}</svg>`

describe('parseFrame', () => {
  it('lê um SVG do Inkscape e tira o que é de editor, sem avisar disso', () => {
    const { frame, warnings } = parseFrame(move1, 'move-1.svg')
    expect(frame.name).toBe('move-1.svg')
    expect(frame.root.tag).toBe('svg')
    expect(frame.root.attrs.viewBox).toBe('0 0 100 100')
    expect(find(frame.root, 'ball')?.attrs.cx).toBe('10')
    expect(find(frame.root, 'layer1')).toBeDefined()
    expect(find(frame.root, 'base')).toBeUndefined()

    const text = serialize(frame.root)
    expect(text).not.toMatch(/inkscape|sodipodi/)
    expect(warnings).toEqual([])
  })

  it('não toca na página: cada quadro é um documento próprio (bug 3)', () => {
    const before = document.documentElement.outerHTML
    parseFrame(move1, 'a.svg')
    parseFrame(move1, 'b.svg')
    expect(document.documentElement.outerHTML).toBe(before)
    expect(document.querySelectorAll('[id]')).toHaveLength(0)
  })

  it('o mesmo id em quadros diferentes não se confunde (bug 3)', () => {
    const a = parseFrame(svg('<rect id="r" x="1"/>'), 'a')
    const b = parseFrame(svg('<rect id="r" x="2"/>'), 'b')
    expect(find(a.frame.root, 'r')?.attrs.x).toBe('1')
    expect(find(b.frame.root, 'r')?.attrs.x).toBe('2')
  })

  it('tira script, manipuladores, foreignObject, <style> e referências externas (bug 6)', () => {
    const { frame, warnings } = parseFrame(hostile1, 'hostile-1.svg')
    const text = serialize(frame.root)

    expect(text).not.toMatch(/<script/i)
    expect(text).not.toMatch(/foreignObject/i)
    expect(text).not.toMatch(/<style/i)
    expect(text).not.toMatch(/\bon[a-z]+=/i)
    expect(text).not.toMatch(/alert/)
    expect(text).not.toMatch(/javascript:/i)
    expect(text).not.toMatch(/evil\.test/)

    // O que é inofensivo continua lá.
    expect(find(frame.root, 'r')?.attrs).toMatchObject({ x: '10', width: '20' })
    expect(find(frame.root, 'c')).toBeDefined()

    const codes = warnings.map((w) => w.code)
    expect(codes).toContain('sanitized')
    expect(codes).toContain('stylesheet-removed')
    const removed = warnings.find((w) => w.code === 'sanitized')!.message
    expect(removed).toContain('<script>')
    expect(removed).toContain('onclick')
    expect(removed).toContain('onload')
  })

  it('url() de fora sai do estilo e dos atributos; url(#id) fica', () => {
    const { frame } = parseFrame(
      svg('<rect id="a" style="fill:url(http://evil.test/x)"/><rect id="b" fill="url(https://evil.test/x)"/><rect id="c" fill="url(#grad)"/>'),
      'u',
    )
    expect(find(frame.root, 'a')?.attrs.style).toBeUndefined()
    expect(find(frame.root, 'b')?.attrs.fill).toBeUndefined()
    expect(find(frame.root, 'c')?.attrs.fill).toBe('url(#grad)')
  })

  it('href só para dentro do arquivo ou imagem embutida', () => {
    const { frame } = parseFrame(
      svg(
        '<use id="u1" xlink:href="#a"/><use id="u2" href="#a"/>' +
          '<image id="i1" xlink:href="data:image/png;base64,AAAA"/><image id="i2" xlink:href="data:image/svg+xml;base64,AAAA"/>' +
          '<image id="i3" href="https://evil.test/p.png"/>',
      ),
      'h',
    )
    expect(find(frame.root, 'u1')?.attrs['xlink:href']).toBe('#a')
    expect(find(frame.root, 'u2')?.attrs.href).toBe('#a')
    expect(find(frame.root, 'i1')?.attrs['xlink:href']).toMatch(/^data:image\/png/)
    expect(find(frame.root, 'i2')?.attrs['xlink:href']).toBeUndefined()
    expect(find(frame.root, 'i3')?.attrs.href).toBeUndefined()
    expect(serialize(frame.root)).toContain('xmlns:xlink=')
  })

  it('mantém o texto de <title> e <text>', () => {
    const { frame } = parseFrame(svg('<title>Oi</title><text id="t" x="1">olá</text>'), 't')
    expect(find(frame.root, 't')?.children).toEqual(['olá'])
    expect(serialize(frame.root)).toContain('<title>Oi</title>')
  })

  it('XML inválido vira erro com o nome do arquivo', () => {
    expect(() => parseFrame('<svg xmlns="http://www.w3.org/2000/svg"><g></svg>', 'quebrado.svg')).toThrow(FrameParseError)
    expect(() => parseFrame('<svg xmlns="http://www.w3.org/2000/svg"><g></svg>', 'quebrado.svg')).toThrow(/^quebrado\.svg: XML inválido/)
    expect(() => parseFrame('', 'vazio.svg')).toThrow(/vazio\.svg/)
  })

  it('arquivo que não é SVG vira erro', () => {
    expect(() => parseFrame('<html xmlns="http://www.w3.org/1999/xhtml"><body/></html>', 'pagina.html')).toThrow(/não é um SVG/)
    expect(() => parseFrame('<svg><rect/></svg>', 'sem-namespace.svg')).toThrow(/não é um SVG/)
  })
})

describe('parseFrames', () => {
  it('um arquivo ruim não derruba os outros e a ordem se mantém', () => {
    const r = parseFrames([
      { name: 'a.svg', text: svg('<rect id="r"/>') },
      { name: 'b.svg', text: '<svg' },
      { name: 'c.svg', text: svg('<rect id="r"/>') },
    ])
    expect(r.map((x) => [x.name, x.ok])).toEqual([
      ['a.svg', true],
      ['b.svg', false],
      ['c.svg', true],
    ])
    expect(r[1].ok === false && r[1].error).toMatch(/b\.svg/)
  })

  it('o aviso identifica o quadro pelo nome, não pela posição (que muda ao reordenar)', () => {
    const r = parseFrames([
      { name: 'a.svg', text: svg('<rect id="r"/>') },
      { name: 'b.svg', text: svg('<script>1</script><rect id="r"/>') },
    ])
    const w = r[1].ok ? r[1].warnings[0] : undefined
    expect(w?.frame).toBeUndefined()
    expect(w?.message).toMatch(/^b\.svg: removido por segurança/)
  })
})

describe('readTexts', () => {
  it('mantém a ordem dos arquivos mesmo quando a leitura termina em outra (bug 1)', async () => {
    const source = (name: string, ms: number) => ({ name, text: () => new Promise<string>((ok) => setTimeout(() => ok(`conteúdo de ${name}`), ms)) })
    const out = await readTexts([source('1.svg', 30), source('2.svg', 1), source('3.svg', 15)])
    expect(out.map((f) => f.name)).toEqual(['1.svg', '2.svg', '3.svg'])
    expect(out[0].text).toBe('conteúdo de 1.svg')
  })
})

describe('do arquivo ao SVG animado', () => {
  const load = async (set: string, n: number) => {
    const files = import.meta.glob('./__fixtures__/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    return parseFrames(Array.from({ length: n }, (_, i) => ({ name: `${set}-${i + 1}.svg`, text: files[`./__fixtures__/${set}-${i + 1}.svg`] })))
  }
  const build = async (set: string, n: number) => {
    const results = await load(set, n)
    expect(results.every((r) => r.ok)).toBe(true)
    return buildAnimation(results.flatMap((r) => (r.ok ? [r.frame] : [])))
  }

  it('move: a bola anda e troca de cor; o chão e o resto não entram', async () => {
    const r = await build('move', 3)
    expect(r.tracks.map((t) => `${t.id}.${t.property}`)).toEqual(['ball.fill', 'ball.cx'])
    expect(r.warnings.map((w) => w.code)).toEqual(['no-id', 'no-id', 'no-id'])
    await expect(r.svg).toMatchFileSnapshot('./__snapshots__/move.svg')
  })

  it('spin: rotate com centro, mesmo quando um quadro usa espaço no lugar de vírgula', async () => {
    const r = await build('spin', 3)
    expect(r.warnings).toEqual([])
    expect(r.css).toContain('translate(50px, 50px) rotate(45deg) translate(-50px, -50px)')
    await expect(r.svg).toMatchFileSnapshot('./__snapshots__/spin.svg')
  })

  it('morph: paths com a mesma estrutura animam d, cor e espessura, sem aviso', async () => {
    const r = await build('morph', 3)
    expect(r.warnings).toEqual([])
    expect(r.tracks.map((t) => t.property)).toEqual(['d', 'fill', 'stroke-width'])
    expect(r.css).toContain("d: path('M 10 30 L 90 30 L 50 70 Z');")
    await expect(r.svg).toMatchFileSnapshot('./__snapshots__/morph.svg')
  })

  it('gap: o quadro do meio sem transform fica a 50% como none (bug 2)', async () => {
    const r = await build('gap', 3)
    expect(r.css).toMatch(/50% \{\n\s+transform: none;/)
    await expect(r.svg).toMatchFileSnapshot('./__snapshots__/gap.svg')
  })
})
