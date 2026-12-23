import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { byTime, parseLog, serialize } from '../core/log';
import { mergeMaps, type Stamped } from '../core/merge';
import { isMapDoc, type DB, type StoredEvent } from './local';

/** Sao lưu mọi dữ liệu học, theo đúng cấu trúc của kho dữ liệu. Không chứa mã truy cập. */
export async function exportZip(db: DB): Promise<Uint8Array> {
  const files: Zippable = {};
  const logs = new Map<string, StoredEvent[]>();
  for (const e of await db.getAll('events')) logs.set(e.file, [...(logs.get(e.file) ?? []), e]);
  for (const [path, events] of logs) files[path] = strToU8(events.sort(byTime).map(serialize).join('\n') + '\n');
  for (const d of await db.getAll('docs')) {
    files[d.path] = d.data instanceof ArrayBuffer ? [new Uint8Array(d.data), { level: 0 }] : strToU8(JSON.stringify(d.data));
  }
  return zipSync(files);
}

const allowed = (p: string) =>
  !p.includes('..') && /^(log\/\d{4}-\d{2}\/[^/]+\.jsonl|words\/(oxford|edits)\.json|mistakes\.json|settings\.json|results\/[^/]+\.json|exams\/[^/]+\/[^/]+\.(json|pdf|mp3))$/.test(p);

/** Khôi phục bằng cách gộp: dữ liệu mới hơn đang có ở máy không bị mất. */
export async function importZip(db: DB, bytes: Uint8Array): Promise<{ events: number; files: number }> {
  let zip: Record<string, Uint8Array>;
  try {
    zip = unzipSync(bytes, { filter: (f) => allowed(f.name) });
  } catch {
    throw new Error('File này không phải bản sao lưu ZIP hợp lệ.');
  }
  const entries = Object.entries(zip).map(([path, raw]) => ({ path, raw, json: path.endsWith('.json') ? (JSON.parse(strFromU8(raw)) as unknown) : null }));
  if (!entries.length) throw new Error('Không thấy dữ liệu QCenglish trong file ZIP này.');
  const out = { events: 0, files: 0 };
  const tx = db.transaction(['events', 'docs'], 'readwrite');
  const events = tx.objectStore('events');
  const docs = tx.objectStore('docs');
  for (const { path, raw, json } of entries) {
    if (path.startsWith('log/')) {
      for (const e of parseLog(strFromU8(raw))) {
        out.events++;
        if (!(await events.get(e.id))) await events.put({ ...e, file: path, sent: 0 });
      }
      continue;
    }
    out.files++;
    const old = await docs.get(path);
    if (old && !isMapDoc(path)) continue;
    const data = json === null ? (raw.slice().buffer as ArrayBuffer) : old ? mergeMaps(old.data as Stamped, json as Stamped) : json;
    await docs.put({ path, data, sha: old?.sha ?? null, dirty: 1, rev: (old?.rev ?? 0) + 1 });
  }
  await tx.done;
  return out;
}
