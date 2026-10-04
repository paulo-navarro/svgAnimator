/**
 * Projetos no IndexedDB, sem biblioteca: uma loja só, um registro por projeto, com o
 * arquivo (`exportProject`) dentro. O localStorage não serve: o SVG pesa e ele guarda
 * só texto pequeno. Tudo pode falhar (janela privada, dados bloqueados): quem chama
 * trata o erro e o app segue sem salvar.
 */
export interface StoredProject {
  id: string
  name: string
  updatedAt: number
  frames: number
  data: string
}

const DB = 'svganimator'
const STORE = 'projects'

export const storageAvailable = (): boolean => {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null
  } catch {
    return false
  }
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!storageAvailable()) return reject(new Error('IndexedDB indisponível'))
    let request: IDBOpenDBRequest
    try {
      request = indexedDB.open(DB, 1)
    } catch (e) {
      return reject(e)
    }
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('não abriu o IndexedDB'))
    request.onblocked = () => reject(new Error('IndexedDB bloqueado'))
  })
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = work(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = () => reject(tx.error ?? new Error('falha no IndexedDB'))
      tx.onabort = () => reject(tx.error ?? new Error('transação abortada'))
    })
  } finally {
    db.close()
  }
}

export async function listProjects(): Promise<StoredProject[]> {
  const all = await run<StoredProject[]>('readonly', (s) => s.getAll())
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export const saveProject = (p: StoredProject) => run('readwrite', (s) => s.put(p)).then(() => undefined)
export const deleteProject = (id: string) => run('readwrite', (s) => s.delete(id)).then(() => undefined)
