import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseLog, type RevEvent } from '../../src/core/log';
import { exportZip, importZip } from '../../src/store/backup';
import { GitHub, GitHubError } from '../../src/store/github';
import { addEvent, getDoc, openLocal, patchMap, pendingCount, putDoc, type DB } from '../../src/store/local';
import { loadBinary, sync } from '../../src/store/sync';
import { FakeGitHub } from '../fixtures/fake-github';

const T = new Date(2026, 11, 23, 9).getTime();
const LOG = (d: string) => `log/2026-12/${d}.jsonl`;
const rev = (id: string, t = T): RevEvent => ({ id, t, k: 'rev', w: 'tu1-1', g: 3, dir: 'en', ms: 1 });
let hub: FakeGitHub;
let n = 0;
const device = (): Promise<DB> => openLocal(`may${n++}`);
const gh = (token = 'ma-thu') => new GitHub({ repo: 'chu/kho', token }, hub.fetch);
const ids = async (db: DB) => (await db.getAllKeys('events')).sort();
beforeEach(() => {
  hub = new FakeGitHub();
  hub.set('README.md', 'x');
});

describe('đồng bộ', () => {
  it('hai máy cùng ghi không mất dòng nào', async () => {
    const [a, b] = [await device(), await device()];
    for (let i = 0; i < 20; i++) {
      await addEvent(a, rev(`a${i}`, T + i), 'a');
      await addEvent(b, rev(`b${i}`, T + i), 'b');
      if (i % 5 === 0) await Promise.all([sync(a, gh()), sync(b, gh())]);
    }
    await sync(a, gh());
    await sync(b, gh());
    await sync(a, gh());
    expect(parseLog(hub.text(LOG('a')))).toHaveLength(20);
    expect(parseLog(hub.text(LOG('b')))).toHaveLength(20);
    expect(await ids(a)).toHaveLength(40);
    expect(await ids(b)).toEqual(await ids(a));
    expect(await pendingCount(a)).toBe(0);
  });
  it('hai máy đặt trùng tên vẫn không mất dòng', async () => {
    const [a, b] = [await device(), await device()];
    await addEvent(a, rev('a1'), 'chung');
    await addEvent(b, rev('b1'), 'chung');
    let once = true;
    hub.beforePut = (p) => {
      if (once) hub.set(p, JSON.stringify(rev('b0')) + '\n');
      once = false;
    };
    await sync(a, gh());
    await sync(b, gh());
    expect(parseLog(hub.text(LOG('chung'))).map((e) => e.id).sort()).toEqual(['a1', 'b0', 'b1']);
  });
  it('mất mạng thì giữ lại, có mạng thì gửi đủ', async () => {
    const a = await device();
    hub.offline = true;
    for (let i = 0; i < 5; i++) await addEvent(a, rev(`a${i}`, T + i), 'a');
    await patchMap(a, 'words/edits.json', { x: { known: true, at: 1 } });
    await expect(sync(a, gh())).rejects.toMatchObject({ cause: 'offline' });
    expect(await pendingCount(a)).toBe(6);
    hub.offline = false;
    await sync(a, gh());
    expect(await pendingCount(a)).toBe(0);
    expect(parseLog(hub.text(LOG('a')))).toHaveLength(5);
  });
  it('đứt mạng giữa chừng không bỏ dấu chờ gửi', async () => {
    const a = await device();
    await addEvent(a, rev('a1'), 'a');
    hub.beforePut = () => { throw new TypeError('đứt'); };
    await expect(sync(a, gh())).rejects.toBeInstanceOf(GitHubError);
    expect(await pendingCount(a)).toBe(1);
    hub.beforePut = null;
    await sync(a, gh());
    expect(await pendingCount(a)).toBe(0);
  });
  it('file dùng chung bị xung đột thì gộp theo mục', async () => {
    const [a, b] = [await device(), await device()];
    await patchMap(a, 'mistakes.json', { p: { v: 'a', at: 5 }, q: { v: 'a', at: 1 } });
    await patchMap(b, 'mistakes.json', { q: { v: 'b', at: 2 }, r: { v: 'b', at: 1 } });
    await sync(a, gh());
    let left = 3;
    hub.beforePut = (p) => {
      if (left-- > 0) hub.set(p, JSON.stringify({ ...hub.json<object>(p), [`z${left}`]: { v: 'z', at: 1 } }));
    };
    await sync(b, gh());
    const got = hub.json<Record<string, { v: string }>>('mistakes.json');
    expect(Object.entries(got).map(([k, x]) => k + x.v).sort()).toEqual(['pa', 'qb', 'rb', 'z0z', 'z1z', 'z2z']);
    await sync(a, gh());
    expect(await getDoc(a, 'mistakes.json')).toEqual(got);
    expect(await pendingCount(a)).toBe(0);
  });
  it('xung đột quá 5 lần thì dừng, dữ liệu vẫn còn', async () => {
    const a = await device();
    await patchMap(a, 'mistakes.json', { p: { at: 5 } });
    hub.beforePut = (p) => hub.set(p, JSON.stringify({ z: { at: Math.random() } }));
    await expect(sync(a, gh())).rejects.toMatchObject({ cause: 'conflict' });
    expect(await pendingCount(a)).toBe(1);
  });
  it('sửa trong lúc đang gửi vẫn còn chờ gửi', async () => {
    const a = await device();
    await putDoc(a, 'results/r.json', { v: 1 });
    const g = gh();
    const real = g.put.bind(g);
    g.put = async (...args) => {
      const sha = await real(...args);
      await putDoc(a, 'results/r.json', { v: 2 });
      g.put = real;
      return sha;
    };
    await sync(a, g);
    expect(await pendingCount(a)).toBe(1);
    await sync(a, g);
    expect(hub.json('results/r.json')).toEqual({ v: 2 });
  });
  it('không đổi thì không ghi gì thêm', async () => {
    const a = await device();
    await addEvent(a, rev('a1'), 'a');
    await patchMap(a, 'settings.json', { newPerDay: { v: 9, at: 1 } });
    await sync(a, gh());
    const { puts } = hub;
    expect(await sync(a, gh())).toBe(false);
    expect(hub.puts).toBe(puts);
  });
  it('báo đúng nguyên nhân', async () => {
    const a = await device();
    await expect(sync(a, gh('sai'))).rejects.toMatchObject({ cause: 'badToken' });
    const old = new GitHub({ repo: 'chu/kho', token: 'sai', expires: Date.now() - 1 }, hub.fetch);
    await expect(sync(a, old)).rejects.toMatchObject({ cause: 'expired' });
    await expect(sync(a, new GitHub({ repo: 'chu/khac', token: 'ma-thu' }, hub.fetch))).rejects.toMatchObject({ cause: 'noRepo' });
    hub.expires = '2027-01-02 03:04:05 UTC';
    const g = gh();
    await sync(a, g);
    expect(g.expires).toBe(Date.UTC(2027, 0, 2, 3, 4, 5));
  });
  it('PDF sang máy khác nguyên vẹn từng byte', async () => {
    const [a, b] = [await device(), await device()];
    const bytes = new Uint8Array(100_000).map((_, i) => (i * 31) % 256);
    await putDoc(a, 'exams/e/de.pdf', bytes.slice().buffer);
    await sync(a, gh());
    await sync(b, gh());
    expect(await b.get('docs', 'exams/e/de.pdf')).toBeUndefined();
    expect(new Uint8Array(await loadBinary(b, gh(), 'exams/e/de.pdf'))).toEqual(bytes);
    hub.offline = true;
    expect(new Uint8Array(await loadBinary(b, gh(), 'exams/e/de.pdf'))).toEqual(bytes);
  });
});

describe('sao lưu', () => {
  const dump = async (db: DB) => ({
    events: await db.getAll('events').then((x) => x.map(({ sent: _, ...e }) => e)),
    docs: await db.getAll('docs').then((x) => x.map((d) => [d.path, d.data instanceof ArrayBuffer ? [...new Uint8Array(d.data)] : d.data])),
  });
  it('khôi phục ZIP cho dữ liệu giống hệt', async () => {
    const [a, b] = [await device(), await device()];
    for (let i = 0; i < 30; i++) await addEvent(a, rev(`a${i}`, T + i * 86_400_000), 'a');
    await addEvent(a, { id: 'u', t: T + 5, k: 'undo', of: 'a0' }, 'a');
    await patchMap(a, 'words/edits.json', { 'tu1-1': { vi: [['n', 'nghĩa đã sửa']], known: false, at: 3 } });
    await putDoc(a, 'exams/e/de.pdf', new Uint8Array([1, 2, 0, 255]).buffer);
    await a.put('kv', 'bi-mat-khong-duoc-lo', 'token');
    const zip = await exportZip(a);
    expect(Buffer.from(zip).includes('bi-mat')).toBe(false);
    await importZip(b, zip);
    expect(await dump(b)).toEqual(await dump(a));
    await importZip(b, zip);
    expect(await dump(b)).toEqual(await dump(a));
  });
  it('khôi phục không đè dữ liệu mới hơn, từ chối file lạ', async () => {
    const a = await device();
    await patchMap(a, 'words/edits.json', { x: { known: false, at: 1 } });
    const zip = await exportZip(a);
    await patchMap(a, 'words/edits.json', { x: { known: true, at: 2 } });
    await importZip(a, zip);
    expect(await getDoc(a, 'words/edits.json')).toEqual({ x: { known: true, at: 2 } });
    await expect(importZip(a, new Uint8Array([1, 2, 3]))).rejects.toThrow('ZIP');
  });
});
