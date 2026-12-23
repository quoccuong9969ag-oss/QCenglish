import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { logPath, type LogEvent } from '../core/log';

export type StoredEvent = LogEvent & { file: string; sent: 0 | 1 };
export interface Doc {
  path: string;
  /** JSON đã đọc, hoặc ArrayBuffer với PDF và MP3. */
  data: unknown;
  /** Mã SHA của bản trên GitHub ứng với `data`. */
  sha: string | null;
  dirty: 0 | 1;
  /** Tăng sau mỗi lần sửa tại máy, để không xóa nhầm cờ `dirty` khi có sửa mới lúc đang gửi. */
  rev: number;
}
interface Schema extends DBSchema {
  events: { key: string; value: StoredEvent; indexes: { sent: number } };
  docs: { key: string; value: Doc; indexes: { dirty: number } };
  /** SHA của các file nhật ký đã đọc. */
  shas: { key: string; value: string };
  /** Chỉ ở máy này: mã truy cập, tên thiết bị, bài đang làm. Không bao giờ gửi đi hay sao lưu. */
  kv: { key: string; value: unknown };
}
export type DB = IDBPDatabase<Schema>;

export function openLocal(name = 'qcenglish'): Promise<DB> {
  return openDB<Schema>(name, 1, {
    upgrade(db) {
      db.createObjectStore('events', { keyPath: 'id' }).createIndex('sent', 'sent');
      db.createObjectStore('docs', { keyPath: 'path' }).createIndex('dirty', 'dirty');
      db.createObjectStore('shas');
      db.createObjectStore('kv');
    },
  });
}

export const isMapDoc = (path: string): boolean => path === 'words/edits.json' || path === 'mistakes.json' || path === 'settings.json';

export async function addEvent(db: DB, e: LogEvent, device: string): Promise<void> {
  await db.put('events', { ...e, file: logPath(e.t, device), sent: 0 });
}

export async function getDoc<T>(db: DB, path: string): Promise<T | undefined> {
  return (await db.get('docs', path))?.data as T | undefined;
}

/** Ghi một file tại máy và đánh dấu chờ gửi. */
export async function putDoc(db: DB, path: string, data: unknown): Promise<void> {
  const tx = db.transaction('docs', 'readwrite');
  const old = await tx.store.get(path);
  await tx.store.put({ path, data, sha: old?.sha ?? null, dirty: 1, rev: (old?.rev ?? 0) + 1 });
  await tx.done;
}

/** Sửa vài mục của một file dùng chung, đọc và ghi trong cùng giao dịch để hai thẻ trình duyệt không đè nhau. */
export async function patchMap<T extends Record<string, unknown>>(db: DB, path: string, changes: T): Promise<T> {
  const tx = db.transaction('docs', 'readwrite');
  const old = await tx.store.get(path);
  const data = { ...((old?.data as T | undefined) ?? {}), ...changes } as T;
  await tx.store.put({ path, data, sha: old?.sha ?? null, dirty: 1, rev: (old?.rev ?? 0) + 1 });
  await tx.done;
  return data;
}

export async function pendingCount(db: DB): Promise<number> {
  const [e, d] = await Promise.all([db.countFromIndex('events', 'sent', 0), db.countFromIndex('docs', 'dirty', 1)]);
  return e + d;
}
