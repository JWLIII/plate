// IndexedDB: a local copy of every table, plus an outbox of changes waiting to sync.
import { openDB, type IDBPDatabase } from 'idb';
import type { TableName } from './types';

export const TABLES: TableName[] = [
  'profiles', 'settings', 'usda', 'off', 'custom', 'amounts', 'recipes', 'ingredients',
  'templates', 'log', 'favorites', 'densities'
];

export interface OutboxItem {
  key: string; // `${table}:${id}`
  table: TableName;
  row: any;
}

let dbp: Promise<IDBPDatabase> | null = null;

export function db() {
  if (!dbp) {
    dbp = openDB('plate', 1, {
      upgrade(d) {
        for (const t of TABLES) d.createObjectStore(t, { keyPath: 'id' });
        d.createObjectStore('outbox', { keyPath: 'key' });
        d.createObjectStore('meta');
      }
    });
  }
  return dbp;
}

export async function loadAll(): Promise<Record<TableName, any[]>> {
  const d = await db();
  const out = {} as Record<TableName, any[]>;
  await Promise.all(TABLES.map(async (t) => { out[t] = await d.getAll(t); }));
  return out;
}

export async function putRows(table: TableName, rows: any[]) {
  const d = await db();
  const tx = d.transaction(table, 'readwrite');
  for (const r of rows) tx.store.put(r);
  await tx.done;
}

export async function enqueue(items: OutboxItem[]) {
  const d = await db();
  const tx = d.transaction('outbox', 'readwrite');
  for (const i of items) tx.store.put(i);
  await tx.done;
}

export async function outbox(): Promise<OutboxItem[]> {
  return (await db()).getAll('outbox');
}

/** Remove sent items, unless they were changed again while the request was in flight. */
export async function clearSent(sent: OutboxItem[]) {
  const d = await db();
  const tx = d.transaction('outbox', 'readwrite');
  for (const s of sent) {
    const cur = await tx.store.get(s.key);
    if (cur && cur.row.updated_at === s.row.updated_at) await tx.store.delete(s.key);
  }
  await tx.done;
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db()).get('meta', key);
}

export async function setMeta(key: string, value: unknown) {
  await (await db()).put('meta', value, key);
}
