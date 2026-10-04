// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { parseFrame } from '../core/index.ts'
import { defaultSettings, type FrameItem, type Project } from './project.ts'
import { exportProject, fileNameFor, FORMAT, importProject, migrate, VERSION } from './projectFile.ts'
import v1 from './__fixtures__/project-v1.svganim.json?raw'

const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">${body}</svg>`
const item = (name: string, body: string, extra: Partial<FrameItem> = {}): FrameItem => {
  const { frame, warnings } = parseFrame(svg(body), name)
  return { id: name, name, frame, warnings, weight: 1, ...extra }
}
const sample = (): Project => ({
  name: 'Meu teste',
  settings: { ...defaultSettings, duration: 3, direction: 'alternate', hold: 0.5, disabledTracks: ['a|x'] },
  frames: [item('a.svg', '<rect id="a" x="0"/>', { weight: 2, easing: 'ease-out' }), item('b.svg', '<rect id="a" x="9"/>')],
})

describe('exportProject / importProject', () => {
  it('ida e volta: tudo que importa sobrevive', () => {
    const r = importProject(exportProject(sample()))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.project.name).toBe('Meu teste')
    expect(r.project.settings).toEqual(sample().settings)
    expect(r.project.frames.map((f) => [f.name, f.weight, f.easing])).toEqual([
      ['a.svg', 2, 'ease-out'],
      ['b.svg', 1, undefined],
    ])
    expect(r.project.frames[0].frame.root.children).toEqual(sample().frames[0].frame.root.children)
    expect(r.skipped).toEqual([])
  })

  it('o arquivo diz o formato e a versão, e é JSON legível', () => {
    const file = JSON.parse(exportProject(sample(), new Date('2026-09-25T10:00:00Z')))
    expect(file).toMatchObject({ format: FORMAT, version: VERSION, name: 'Meu teste', savedAt: '2026-09-25T10:00:00.000Z' })
    expect(file.frames[0]).toMatchObject({ name: 'a.svg', weight: 2, easing: 'ease-out' })
    expect(file.frames[0].svg).toContain('<rect')
    expect(file.frames[1]).not.toHaveProperty('easing')
  })

  it('abre o arquivo da versão 1 guardado na fixture (o contrato que uma migração futura precisa respeitar)', () => {
    const r = importProject(v1)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.project.name).toBe('Bola quicando')
    // O arquivo da v1 não tem os campos de path (vieram depois): caem nos padrões, sem migração.
    expect(r.project.settings).toEqual({ duration: 2, delay: 0.5, infinite: false, iterations: 3, direction: 'alternate', fill: 'forwards', hold: 1, matchByPosition: false, disabledTracks: ['ball|fill'], pathMode: 'native', morph: true, morphSteps: 12, reducedMotion: true, compact: false })
    expect(r.project.frames).toHaveLength(2)
    expect(r.project.frames[0]).toMatchObject({ name: 'frame-1.svg', weight: 2, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' })
    expect(r.project.frames[1].easing).toBeUndefined()
  })
})

describe('importProject: o arquivo é entrada não confiável', () => {
  const file = (over: Record<string, unknown>) => JSON.stringify({ format: FORMAT, version: 1, name: 'x', settings: {}, frames: [], ...over })

  it('recusa o que não é JSON, não é do app ou não tem quadros', () => {
    expect(importProject('lixo')).toEqual({ ok: false, error: 'o arquivo não é um JSON válido' })
    expect(importProject('[]').ok).toBe(false)
    expect(importProject(JSON.stringify({ format: 'outra-coisa', version: 1 })).ok).toBe(false)
    expect(importProject(file({ frames: 'não' }))).toMatchObject({ ok: false, error: expect.stringContaining('lista de quadros') })
  })

  it('SVG hostil dentro do arquivo sai limpo, com aviso', () => {
    const r = importProject(file({ frames: [{ name: 'h.svg', svg: svg('<script>alert(1)</script><rect id="r" onclick="x()"/>'), weight: 1 }] }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const text = JSON.stringify(r.project.frames[0].frame.root)
    expect(text).not.toMatch(/script|onclick|alert/)
    expect(r.warnings.map((w) => w.code)).toContain('sanitized')
  })

  it('easing malicioso é descartado', () => {
    const r = importProject(file({ frames: [{ name: 'a.svg', svg: svg('<rect id="r"/>'), weight: 1, easing: 'ease; } body { display:none' }] }))
    expect(r.ok && r.project.frames[0].easing).toBeUndefined()
  })

  it('os campos de path: valores válidos passam, inválidos voltam ao padrão, passos são limitados', () => {
    const ok = importProject(file({ settings: { pathMode: 'flipbook', morph: false, morphSteps: 24, reducedMotion: false, compact: true } }))
    expect(ok.ok && ok.project.settings).toMatchObject({ pathMode: 'flipbook', morph: false, morphSteps: 24, reducedMotion: false, compact: true })
    const bad = importProject(file({ settings: { pathMode: 'smil', morph: 'sim', morphSteps: 99999, reducedMotion: 0, compact: 'x' } }))
    expect(bad.ok && bad.project.settings).toMatchObject({ pathMode: 'native', morph: true, morphSteps: 100, reducedMotion: true, compact: false })
    const low = importProject(file({ settings: { morphSteps: 0 } }))
    expect(low.ok && low.project.settings.morphSteps).toBe(2)
  })

  it('valores fora do intervalo ou do tipo voltam ao padrão ou são limitados', () => {
    const r = importProject(file({ settings: { duration: -5, delay: 'x', iterations: 99999, direction: 'sideways', fill: 7, hold: 1e9, disabledTracks: [1, 'ok|x', { a: 1 }] }, frames: [{ name: 'a.svg', svg: svg('<rect id="r"/>'), weight: -1 }] }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.project.settings).toMatchObject({ duration: 0.1, delay: defaultSettings.delay, iterations: 1000, direction: 'normal', fill: 'none', hold: 1000, disabledTracks: ['ok|x'] })
    expect(r.project.frames[0].weight).toBeGreaterThan(0)
  })

  it('quadro quebrado ou sem SVG é pulado e dito; os outros entram', () => {
    const r = importProject(file({ frames: [{ name: 'a.svg', svg: svg('<rect id="r"/>') }, { name: 'quebrado.svg', svg: '<svg' }, { name: 'sem.svg' }, 7] }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.project.frames).toHaveLength(1)
    expect(r.skipped).toHaveLength(3)
    expect(r.skipped[0]).toMatch(/quebrado\.svg/)
  })

  it('limita a quantidade de quadros', () => {
    const frames = Array.from({ length: 301 }, (_, i) => ({ name: `${i}.svg`, svg: svg('<rect id="r"/>') }))
    expect(importProject(file({ frames }))).toMatchObject({ ok: false, error: expect.stringContaining('quadros demais') })
  })

  it('nome vazio ou comprido demais é ajustado', () => {
    expect(importProject(file({ name: '   ' })).ok && (importProject(file({ name: '   ' })) as { project: Project }).project.name).toBe('Sem título')
    const long = importProject(file({ name: 'a'.repeat(500) }))
    expect(long.ok && long.project.name.length).toBe(120)
  })
})

describe('migrate', () => {
  it('versão mais nova que a do app: recusa dizendo qual é', () => {
    expect(migrate({ version: 99 })).toMatch(/mais nova.*v99.*até a v1/)
    expect(importProject(JSON.stringify({ format: FORMAT, version: 99, frames: [] }))).toMatchObject({ ok: false })
  })

  it('sem versão, ou versão inválida: recusa', () => {
    expect(migrate({})).toMatch(/versão/)
    expect(migrate({ version: 0 })).toMatch(/versão/)
    expect(migrate({ version: 1.5 })).toMatch(/versão/)
  })

  it('aplica as migrações em cadeia até a versão de destino', () => {
    const table = { 1: (d: Record<string, unknown>) => ({ ...d, dois: true }), 2: (d: Record<string, unknown>) => ({ ...d, tres: true }) }
    expect(migrate({ version: 1 }, table, 3)).toEqual({ version: 3, dois: true, tres: true })
    expect(migrate({ version: 2 }, table, 3)).toEqual({ version: 3, tres: true })
    expect(migrate({ version: 3 }, table, 3)).toEqual({ version: 3 })
  })

  it('um degrau que falta não passa em silêncio', () => {
    expect(migrate({ version: 1 }, { 1: (d) => d }, 3)).toMatch(/não sei abrir arquivos da versão 2/)
  })
})

describe('fileNameFor', () => {
  it('tira acento e caractere estranho', () => {
    expect(fileNameFor('Bola Quicando!')).toBe('bola-quicando.svganim.json')
    expect(fileNameFor('Ação  é/isso?')).toBe('acao-e-isso.svganim.json')
    expect(fileNameFor('   ')).toBe('projeto.svganim.json')
    expect(fileNameFor('../../etc/passwd')).toBe('etc-passwd.svganim.json')
  })
})
