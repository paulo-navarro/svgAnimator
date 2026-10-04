import type { FrameItem, Project, Settings } from './project.ts'

const LIMIT = 100

export interface History {
  past: Project[]
  present: Project
  future: Project[]
  /** Chave da última alteração, para juntar as seguidas (arrastar ou digitar num campo é uma alteração só). */
  lastKey?: string
}

export type FramePatch = Partial<Pick<FrameItem, 'weight' | 'easing'>>

export type Action =
  | { type: 'add'; items: FrameItem[] }
  | { type: 'remove'; id: string }
  | { type: 'move'; from: number; to: number }
  | { type: 'settings'; patch: Partial<Settings>; coalesce?: boolean }
  | { type: 'frame'; id: string; patch: FramePatch; coalesce?: boolean }
  | { type: 'rename'; name: string }
  /** Troca o projeto inteiro (abrir, importar, novo) e zera o histórico. */
  | { type: 'load'; project: Project }
  | { type: 'undo' }
  | { type: 'redo' }

export const createHistory = (present: Project): History => ({ past: [], present, future: [] })

function commit(state: History, present: Project, key?: string): History {
  if (key && key === state.lastKey) return { ...state, present, future: [] }
  return { past: [...state.past, state.present].slice(-LIMIT), present, future: [], lastKey: key }
}

const same = (a: unknown, b: unknown) => (Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((v, i) => v === b[i]) : a === b)

export function reduce(state: History, action: Action): History {
  const { present } = state
  switch (action.type) {
    case 'add':
      return action.items.length === 0 ? state : commit(state, { ...present, frames: [...present.frames, ...action.items] })

    case 'remove':
      return present.frames.some((f) => f.id === action.id)
        ? commit(state, { ...present, frames: present.frames.filter((f) => f.id !== action.id) })
        : state

    case 'move': {
      const { from, to } = action
      const n = present.frames.length
      if (from === to || from < 0 || to < 0 || from >= n || to >= n) return state
      const frames = [...present.frames]
      frames.splice(to, 0, ...frames.splice(from, 1))
      return commit(state, { ...present, frames })
    }

    case 'settings': {
      const settings = { ...present.settings, ...action.patch }
      if (Object.keys(action.patch).every((k) => same(settings[k as keyof Settings], present.settings[k as keyof Settings]))) return state
      return commit(state, { ...present, settings }, action.coalesce ? `settings:${Object.keys(action.patch).sort().join(',')}` : undefined)
    }

    case 'frame': {
      const target = present.frames.find((f) => f.id === action.id)
      if (!target) return state
      const next = { ...target, ...action.patch }
      if (next.weight === target.weight && next.easing === target.easing) return state
      // `easing: undefined` no patch tira o easing próprio; o spread acima já faz isso.
      const frames = present.frames.map((f) => (f.id === action.id ? next : f))
      return commit(state, { ...present, frames }, action.coalesce ? `frame:${action.id}:${Object.keys(action.patch).sort().join(',')}` : undefined)
    }

    case 'rename':
      return action.name === present.name ? state : commit(state, { ...present, name: action.name }, 'rename')

    case 'load':
      return createHistory(action.project)

    case 'undo': {
      const previous = state.past.at(-1)
      if (!previous) return state
      return { past: state.past.slice(0, -1), present: previous, future: [present, ...state.future] }
    }

    case 'redo': {
      const [next, ...rest] = state.future
      if (!next) return state
      return { past: [...state.past, present], present: next, future: rest }
    }
  }
}
