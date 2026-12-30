/**
 * Wrapper IndexedDB leggero e zero-dipendenze per cache locale query e outbox universale.
 * Se IndexedDB non è disponibile (es. SSR, test Node, modalità privata ristretta)
 * ripiega automaticamente su una Map in memoria senza mai lanciare errori.
 */

export type IdbStoreName = "kv" | "outbox"

const DB_NAME = "vitruvian-local-v1"
const DB_VERSION = 1

const memoryStores: Record<IdbStoreName, Map<string, unknown>> = {
  kv: new Map<string, unknown>(),
  outbox: new Map<string, unknown>(),
}

let dbPromise: Promise<IDBDatabase | null> | null = null

function hasIndexedDb(): boolean {
  return typeof indexedDB !== "undefined" && indexedDB !== null
}

function openDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null)
  if (dbPromise) return dbPromise

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv")
        if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox")
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })

  return dbPromise
}

function runTx<T>(
  store: IdbStoreName,
  mode: IDBTransactionMode,
  op: (s: IDBObjectStore) => IDBRequest<T>,
  fallback: () => T,
): Promise<T> {
  return openDb().then((db) => {
    if (!db) return fallback()
    return new Promise<T>((resolve) => {
      try {
        const tx = db.transaction(store, mode)
        const objStore = tx.objectStore(store)
        const req = op(objStore)
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(fallback())
      } catch {
        resolve(fallback())
      }
    })
  })
}

export async function idbGet<T>(store: IdbStoreName, key: string): Promise<T | undefined> {
  if (!hasIndexedDb()) return memoryStores[store].get(key) as T | undefined
  return runTx<T | undefined>(
    store,
    "readonly",
    (s) => s.get(key) as IDBRequest<T | undefined>,
    () => memoryStores[store].get(key) as T | undefined,
  )
}

export async function idbSet<T>(store: IdbStoreName, key: string, value: T): Promise<void> {
  memoryStores[store].set(key, value)
  if (!hasIndexedDb()) return
  await runTx<IDBValidKey>(
    store,
    "readwrite",
    (s) => s.put(value, key),
    () => key,
  )
}

export async function idbDelete(store: IdbStoreName, key: string): Promise<void> {
  memoryStores[store].delete(key)
  if (!hasIndexedDb()) return
  await runTx(
    store,
    "readwrite",
    (s) => s.delete(key),
    () => undefined,
  )
}

export async function idbGetAll<T>(store: IdbStoreName): Promise<T[]> {
  if (!hasIndexedDb()) return [...memoryStores[store].values()] as T[]
  return runTx<T[]>(
    store,
    "readonly",
    (s) => s.getAll() as IDBRequest<T[]>,
    () => [...memoryStores[store].values()] as T[],
  )
}

export async function idbClear(store: IdbStoreName): Promise<void> {
  memoryStores[store].clear()
  if (!hasIndexedDb()) return
  await runTx(
    store,
    "readwrite",
    (s) => s.clear(),
    () => undefined,
  )
}

export async function idbClearAllStores(): Promise<void> {
  await Promise.all([idbClear("kv"), idbClear("outbox")])
}

/** Solo per test: azzera il fallback in memoria e forza la riapertura del DB se presente. */
export function __resetIdbForTests(): void {
  memoryStores.kv.clear()
  memoryStores.outbox.clear()
  dbPromise = null
}
