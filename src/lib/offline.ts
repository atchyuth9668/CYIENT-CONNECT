const DB_NAME = 'cyient_ai_labs_offline'
const DB_VERSION = 1

import { createSupabaseBrowserClient } from '@/lib/supabase'

const STORES = [
  'trainer_attendance',
  'student_attendance',
  'leave_requests',
  'issue_reports',
]

let dbPromise: Promise<IDBDatabase> | null = null

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const store of STORES) {
        if (!db.objectStoreNames.contains(store)) {
          const s = db.createObjectStore(store, { keyPath: 'id' })
          s.createIndex('idempotency_key', 'idempotency_key', { unique: true })
          s.createIndex('synced_at', 'synced_at', { unique: false })
        }
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export async function queueOfflineRecord<T extends { id?: string; idempotency_key?: string }>(
  storeName: string,
  record: T
): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const db = await openDB()
  const tx = db.transaction(storeName, 'readwrite')
  const store = tx.objectStore(storeName)
  await new Promise<void>((resolve, reject) => {
    const r = store.put(record)
    r.onsuccess = () => resolve()
    r.onerror = () => reject(r.error)
  })
  await txComplete(tx)
}

export async function getPendingRecords<T>(storeName: string): Promise<T[]> {
  if (typeof indexedDB === 'undefined') return []
  const db = await openDB()
  const tx = db.transaction(storeName, 'readonly')
  const store = tx.objectStore(storeName)
  const index = store.index('synced_at')
  return new Promise((resolve, reject) => {
    const r = index.getAll(IDBKeyRange.only(null))
    r.onsuccess = () => resolve(r.result as T[])
    r.onerror = () => reject(r.error)
  })
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result as T)
    req.onerror = (e) => reject(e)
  })
}

export async function syncPendingRecords(storeName: string, table: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const db = await openDB()
  const tx = db.transaction(storeName, 'readwrite')
  const store = tx.objectStore(storeName)
  const ids = await reqToPromise<string[]>(store.getAllKeys() as IDBRequest<string[]>)
  const supabase = createSupabaseBrowserClient()
  for (const id of ids) {
    const record = await reqToPromise<any>(store.get(id) as IDBRequest<any>)
    if (!record || record.synced_at) continue
    try {
      const res = await supabase.from(table).upsert(record, { onConflict: 'idempotency_key' })
      if (res.error) throw res.error
      const updated = { ...record, synced_at: new Date().toISOString() }
      await reqToPromise(store.put(updated) as unknown as IDBRequest<void>)
    } catch {
      // ignore per-record errors; continue
    }
  }
  await txComplete(tx)
}

export async function markSynced(storeName: string, id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const db = await openDB()
  const tx = db.transaction(storeName, 'readwrite')
  const store = tx.objectStore(storeName)
  const record = await new Promise<any>((resolve, reject) => {
    const r = store.get(id)
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  if (record) {
    record.synced_at = new Date().toISOString()
    await new Promise<void>((resolve, reject) => {
      const r = store.put(record)
      r.onsuccess = () => resolve()
      r.onerror = () => reject(r.error)
    })
  }
  await txComplete(tx)
}

export async function removeSyncedRecord(storeName: string, id: string): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const db = await openDB()
  const tx = db.transaction(storeName, 'readwrite')
  const store = tx.objectStore(storeName)
  await new Promise<void>((resolve, reject) => {
    const r = store.delete(id)
    r.onsuccess = () => resolve()
    r.onerror = () => reject(r.error)
  })
  await txComplete(tx)
}

export function isOnline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine
}
