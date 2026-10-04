import { describe, expect, it } from 'vitest'
import { createHistory, reduce, type Action } from './history.ts'
import { DEFAULT_NAME, initialProject, type FrameItem } from './project.ts'
import { extractCss } from './svgText.ts'

const item = (id: string): FrameItem => ({ id, name: `${id}.svg`, frame: { name: `${id}.svg`, root: { tag: 'svg', attrs: {}, children: [] } }, warnings: [], weight: 1 })
const run = (...actions: Action[]) => actions.reduce(reduce, createHistory(initialProject))
const ids = (h: ReturnType<typeof run>) => h.present.frames.map((f) => f.id)

describe('history', () => {
  it('adiciona no fim, na ordem dada', () => {
    expect(ids(run({ type: 'add', items: [item('a'), item('b')] }, { type: 'add', items: [item('c')] }))).toEqual(['a', 'b', 'c'])
  })

  it('adicionar nada não gera passo de histórico', () => {
    expect(run({ type: 'add', items: [] }).past).toHaveLength(0)
  })

  it('remove por id, e id que não existe não muda nada', () => {
    const h = run({ type: 'add', items: [item('a'), item('b')] })
    expect(ids(reduce(h, { type: 'remove', id: 'a' }))).toEqual(['b'])
    expect(reduce(h, { type: 'remove', id: 'zzz' })).toBe(h)
  })

  it('move um quadro para outra posição', () => {
    const h = run({ type: 'add', items: [item('a'), item('b'), item('c')] })
    expect(ids(reduce(h, { type: 'move', from: 0, to: 2 }))).toEqual(['b', 'c', 'a'])
    expect(ids(reduce(h, { type: 'move', from: 2, to: 0 }))).toEqual(['c', 'a', 'b'])
  })

  it('move inválido ou parado não muda nada', () => {
    const h = run({ type: 'add', items: [item('a'), item('b')] })
    expect(reduce(h, { type: 'move', from: 1, to: 1 })).toBe(h)
    expect(reduce(h, { type: 'move', from: 0, to: 5 })).toBe(h)
    expect(reduce(h, { type: 'move', from: -1, to: 0 })).toBe(h)
  })

  it('desfaz e refaz adição, remoção e reordenação', () => {
    let h = run({ type: 'add', items: [item('a'), item('b'), item('c')] }, { type: 'move', from: 0, to: 2 }, { type: 'remove', id: 'b' })
    expect(ids(h)).toEqual(['c', 'a'])
    h = reduce(h, { type: 'undo' })
    expect(ids(h)).toEqual(['b', 'c', 'a'])
    h = reduce(h, { type: 'undo' })
    expect(ids(h)).toEqual(['a', 'b', 'c'])
    h = reduce(h, { type: 'redo' })
    expect(ids(h)).toEqual(['b', 'c', 'a'])
    h = reduce(h, { type: 'redo' })
    expect(ids(h)).toEqual(['c', 'a'])
    expect(reduce(h, { type: 'redo' })).toBe(h)
  })

  it('desfazer sem passado não faz nada', () => {
    const h = createHistory(initialProject)
    expect(reduce(h, { type: 'undo' })).toBe(h)
  })

  it('uma ação nova depois de desfazer descarta o que era refazer', () => {
    let h = run({ type: 'add', items: [item('a')] }, { type: 'add', items: [item('b')] })
    h = reduce(h, { type: 'undo' })
    h = reduce(h, { type: 'add', items: [item('c')] })
    expect(ids(h)).toEqual(['a', 'c'])
    expect(h.future).toHaveLength(0)
  })

  it('digitar num campo de ajuste é um passo de histórico só', () => {
    let h = run(
      { type: 'settings', patch: { duration: 2 }, coalesce: true },
      { type: 'settings', patch: { duration: 2.5 }, coalesce: true },
      { type: 'settings', patch: { duration: 3 }, coalesce: true },
    )
    expect(h.present.settings.duration).toBe(3)
    expect(h.past).toHaveLength(1)
    h = reduce(h, { type: 'undo' })
    expect(h.present.settings.duration).toBe(1)
  })

  it('campos diferentes são passos diferentes', () => {
    const h = run({ type: 'settings', patch: { duration: 2 }, coalesce: true }, { type: 'settings', patch: { delay: 1 }, coalesce: true })
    expect(h.past).toHaveLength(2)
  })

  it('ajuste que não muda nada não gera passo', () => {
    const h = run({ type: 'settings', patch: { duration: 1 } })
    expect(h.past).toHaveLength(0)
  })

  it('ajuste depois de mexer nos quadros é um passo novo, não junta com o anterior', () => {
    const h = run({ type: 'settings', patch: { duration: 2 }, coalesce: true }, { type: 'add', items: [item('a')] }, { type: 'settings', patch: { duration: 3 }, coalesce: true })
    expect(h.past).toHaveLength(3)
  })

  it('sem coalesce, cada mudança de ajuste é um passo (ligar e desligar faixas, por exemplo)', () => {
    const h = run({ type: 'settings', patch: { disabledTracks: ['a|x'] } }, { type: 'settings', patch: { disabledTracks: ['a|x', 'b|y'] } })
    expect(h.past).toHaveLength(2)
    expect(reduce(h, { type: 'undo' }).present.settings.disabledTracks).toEqual(['a|x'])
  })

  it('lista igual no ajuste não gera passo', () => {
    const h = run({ type: 'settings', patch: { disabledTracks: ['a|x'] } })
    expect(reduce(h, { type: 'settings', patch: { disabledTracks: ['a|x'] } })).toBe(h)
  })

  it('guarda no máximo 100 passos', () => {
    let h = createHistory(initialProject)
    for (let i = 0; i < 130; i++) h = reduce(h, { type: 'add', items: [item(`f${i}`)] })
    expect(h.past).toHaveLength(100)
  })
})

describe('extractCss', () => {
  it('tira o CSS do <style> e o recuo comum', () => {
    const svg = '<svg>\n  <style>\n    .a {\n      fill: red;\n    }\n\n    .b { x: 1 }\n  </style>\n</svg>'
    expect(extractCss(svg)).toBe('.a {\n  fill: red;\n}\n\n.b { x: 1 }')
  })

  it('junta vários <style> e devolve vazio quando não há', () => {
    expect(extractCss('<svg><style>a{}</style><style>b{}</style></svg>')).toBe('a{}\n\nb{}')
    expect(extractCss('<svg/>')).toBe('')
  })
})

describe('history: tempo e projeto', () => {
  const two = () => run({ type: 'add', items: [item('a'), item('b')] })
  const weights = (h: ReturnType<typeof run>) => h.present.frames.map((f) => f.weight)

  it('muda o peso e o easing de um quadro, e desfaz', () => {
    let h = reduce(two(), { type: 'frame', id: 'a', patch: { weight: 3 } })
    h = reduce(h, { type: 'frame', id: 'a', patch: { easing: 'ease-out' } })
    expect(weights(h)).toEqual([3, 1])
    expect(h.present.frames[0].easing).toBe('ease-out')
    h = reduce(h, { type: 'undo' })
    expect(h.present.frames[0].easing).toBeUndefined()
    h = reduce(h, { type: 'undo' })
    expect(weights(h)).toEqual([1, 1])
  })

  it('arrastar um bloco (muitos pesos seguidos) é um passo só', () => {
    let h = two()
    for (const w of [1.2, 1.5, 2, 2.4]) h = reduce(h, { type: 'frame', id: 'a', patch: { weight: w }, coalesce: true })
    expect(weights(h)).toEqual([2.4, 1])
    expect(h.past).toHaveLength(2) // o envio dos quadros e o arrasto
    expect(weights(reduce(h, { type: 'undo' }))).toEqual([1, 1])
  })

  it('arrastar quadros diferentes não junta', () => {
    let h = two()
    h = reduce(h, { type: 'frame', id: 'a', patch: { weight: 2 }, coalesce: true })
    h = reduce(h, { type: 'frame', id: 'b', patch: { weight: 2 }, coalesce: true })
    expect(h.past).toHaveLength(3)
  })

  it('tirar o easing (undefined) volta ao padrão; igual ao que já está não gera passo', () => {
    let h = reduce(two(), { type: 'frame', id: 'a', patch: { easing: 'linear' } })
    h = reduce(h, { type: 'frame', id: 'a', patch: { easing: undefined } })
    expect(h.present.frames[0].easing).toBeUndefined()
    expect(reduce(h, { type: 'frame', id: 'a', patch: { weight: 1 } })).toBe(h)
    expect(reduce(h, { type: 'frame', id: 'zzz', patch: { weight: 5 } })).toBe(h)
  })

  it('renomear junta as teclas seguidas e desfaz', () => {
    let h = createHistory(initialProject)
    for (const n of ['B', 'Bo', 'Bol', 'Bola']) h = reduce(h, { type: 'rename', name: n })
    expect(h.present.name).toBe('Bola')
    expect(h.past).toHaveLength(1)
    expect(reduce(h, { type: 'undo' }).present.name).toBe(DEFAULT_NAME)
  })

  it('carregar um projeto troca tudo e zera o histórico', () => {
    const loaded = { ...initialProject, name: 'Outro', frames: [item('x')] }
    const h = reduce(two(), { type: 'load', project: loaded })
    expect(h.present).toBe(loaded)
    expect(h.past).toHaveLength(0)
    expect(h.future).toHaveLength(0)
    expect(reduce(h, { type: 'undo' })).toBe(h)
  })
})

