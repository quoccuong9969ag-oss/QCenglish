import { appendLines, parseLog, type LogEvent } from '../core/log';
import { mergeMaps, type Stamped } from '../core/merge';
import { GitHub, GitHubError } from './github';
import { isMapDoc, type DB, type Doc, type StoredEvent } from './local';

const TRIES = 5;
type Tree = Map<string, string>;
/** Lần đầu dùng SHA đã biết; bị xung đột thì hỏi lại GitHub. */
const currentSha = async (gh: GitHub, tree: Tree, path: string, attempt: number) => (attempt === 1 ? (tree.get(path) ?? null) : gh.shaOf(path));
const isLog = (p: string) => /^log\/\d{4}-\d{2}\/[^/]+\.jsonl$/.test(p);
const isJsonDoc = (p: string) => isMapDoc(p) || p === 'words/oxford.json' || /^exams\/[^/]+\/exam\.json$/.test(p) || /^results\/[^/]+\.json$/.test(p);
const encode = (d: unknown) => (d instanceof ArrayBuffer ? new Uint8Array(d) : new TextEncoder().encode(JSON.stringify(d, null, 1) + '\n'));
const plain = ({ file: _f, sent: _s, ...e }: StoredEvent): LogEvent => e as LogEvent;

/** Chạy lại `job` khi GitHub báo xung đột, tối đa 5 lần. */
async function retrying(job: (attempt: number) => Promise<void>): Promise<void> {
  for (let i = 1; ; i++) {
    try {
      return await job(i);
    } catch (e) {
      if (!(e instanceof GitHubError) || e.cause !== 'conflict' || i >= TRIES) throw e;
      await new Promise((r) => setTimeout(r, 100 * i));
    }
  }
}

/** Đưa sự kiện đọc từ GitHub vào máy. */
async function storeRemoteLog(db: DB, path: string, text: string, sha: string): Promise<void> {
  const tx = db.transaction(['events', 'shas'], 'readwrite');
  const events = tx.objectStore('events');
  for (const e of parseLog(text)) void events.put({ ...e, file: path, sent: 1 });
  void tx.objectStore('shas').put(sha, path);
  await tx.done;
}

/** Gộp bản GitHub vào bản ở máy. Bản ở máy có mục mới hơn thì vẫn còn cờ chờ gửi. */
async function storeRemoteDoc(db: DB, path: string, remote: unknown, sha: string): Promise<void> {
  const tx = db.transaction('docs', 'readwrite');
  const old = await tx.store.get(path);
  if (!old) await tx.store.put({ path, data: remote, sha, dirty: 0, rev: 0 });
  else if (isMapDoc(path)) {
    const data = mergeMaps(old.data as Stamped, remote as Stamped);
    const same = JSON.stringify(data) === JSON.stringify(mergeMaps(remote as Stamped, {}));
    await tx.store.put({ ...old, data, sha, dirty: same ? 0 : 1, rev: old.rev + 1 });
  } else await tx.store.put(old.dirty ? { ...old, sha } : { ...old, data: remote, sha });
  await tx.done;
}

async function pull(db: DB, gh: GitHub, tree: Tree): Promise<boolean> {
  let changed = false;
  for (const [path, sha] of tree) {
    if (isLog(path)) {
      if ((await db.get('shas', path)) === sha) continue;
      await storeRemoteLog(db, path, await gh.text(sha), sha);
      changed = true;
    } else if (isJsonDoc(path)) {
      if ((await db.get('docs', path))?.sha === sha) continue;
      await storeRemoteDoc(db, path, JSON.parse(await gh.text(sha)), sha);
      changed = true;
    }
  }
  return changed;
}

async function pushLog(db: DB, gh: GitHub, tree: Tree, path: string, events: StoredEvent[]): Promise<void> {
  await retrying(async (attempt) => {
    const sha = await currentSha(gh, tree, path, attempt);
    const old = sha ? await gh.text(sha) : '';
    const text = appendLines(old, events.map(plain));
    const next = text === old && sha ? sha : await gh.put(path, new TextEncoder().encode(text), sha, `Nhật ký: ${path}`);
    // GitHub đã nhận đủ, giờ mới bỏ dấu chờ gửi.
    await storeRemoteLog(db, path, text, next);
  });
}

async function pushDoc(db: DB, gh: GitHub, tree: Tree, path: string): Promise<void> {
  await retrying(async (attempt) => {
    const remoteSha = await currentSha(gh, tree, path, attempt);
    const known = (await db.get('docs', path))!;
    if (remoteSha && remoteSha !== known.sha && isMapDoc(path)) await storeRemoteDoc(db, path, JSON.parse(await gh.text(remoteSha)), remoteSha);
    const doc = (await db.get('docs', path)) as Doc;
    if (!doc.dirty) return;
    const sha = await gh.put(path, encode(doc.data), remoteSha, `Cập nhật ${path}`);
    const tx = db.transaction('docs', 'readwrite');
    const now = (await tx.store.get(path))!;
    await tx.store.put({ ...now, sha, dirty: now.rev === doc.rev ? 0 : 1 });
    await tx.done;
  });
}

async function push(db: DB, gh: GitHub, tree: Tree): Promise<void> {
  const files = new Map<string, StoredEvent[]>();
  for (const e of await db.getAllFromIndex('events', 'sent', 0)) files.set(e.file, [...(files.get(e.file) ?? []), e]);
  for (const [path, events] of files) await pushLog(db, gh, tree, path, events);
  // PDF và MP3 đi trước exam.json, để máy khác không thấy đề thiếu file.
  const paths = (await db.getAllKeysFromIndex('docs', 'dirty', 1)).sort((a, b) => Number(a.endsWith('.json')) - Number(b.endsWith('.json')));
  for (const path of paths) await pushDoc(db, gh, tree, path);
}

/** Kéo rồi gửi. Trả về true nếu dữ liệu ở máy có thay đổi từ GitHub. */
export async function sync(db: DB, gh: GitHub): Promise<boolean> {
  const run = async () => {
    const tree = await gh.tree();
    const changed = await pull(db, gh, tree);
    await push(db, gh, tree);
    return changed;
  };
  // Hai thẻ trình duyệt của cùng một máy không đồng bộ cùng lúc.
  return typeof navigator !== 'undefined' && navigator.locks ? navigator.locks.request(`qce-sync-${db.name}`, run) : run();
}

/** Lấy PDF hoặc MP3: có ở máy thì dùng, chưa có thì tải từ GitHub rồi giữ lại. */
export async function loadBinary(db: DB, gh: GitHub | null, path: string): Promise<ArrayBuffer> {
  const have = await db.get('docs', path);
  if (have) return have.data as ArrayBuffer;
  if (!gh) throw new GitHubError('offline');
  const sha = await gh.shaOf(path);
  if (!sha) throw new GitHubError('noRepo', 404);
  const data = await gh.blob(sha);
  await db.put('docs', { path, data, sha, dirty: 0, rev: 0 });
  return data;
}
