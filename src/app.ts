import type { Attempt, Exam, Result } from './core/exam';
import { replay, review, scheduler, Session, type Card } from './core/fsrs';
import { activeReviews, newId, type Dir, type Grade, type LogEvent, type RevEvent } from './core/log';
import type { Mistakes } from './core/mistakes';
import { DEFAULTS, readSettings, type Settings, type SettingsFile } from './core/settings';
import type { Edit, Edits, Word } from './core/words';
import { CAUSE_TEXT, GitHub, GitHubError, type Conn } from './store/github';
import { addEvent, openLocal, patchMap, pendingCount, putDoc, type DB } from './store/local';
import { sync } from './store/sync';

export const DATA_REPO = 'quoccuong9969ag-oss/QCenglish-data';
export type SyncState = { state: 'off' | 'busy' | 'ok' | 'error'; text: string; pending: number };

export class App extends EventTarget {
  db!: DB;
  readonly fsrs = scheduler(true);
  words: Word[] = [];
  edits: Edits = {};
  settings: Settings = DEFAULTS;
  revs: RevEvent[] = [];
  cards = new Map<string, Card>();
  exams = new Map<string, Exam>();
  results: Result[] = [];
  mistakes: Mistakes = {};
  attempt: Attempt | null = null;
  conn: Conn | null = null;
  device = '';
  session!: Session;
  sync: SyncState = { state: 'off', text: '', pending: 0 };
  private running: Promise<void> | null = null;
  private again = false;

  async open(): Promise<void> {
    this.db = await openLocal();
    this.device = ((await this.db.get('kv', 'device')) as string | undefined) ?? '';
    if (!this.device) {
      this.device = `${/iPhone|iPad/.test(navigator.userAgent) ? 'iphone' : 'may-tinh'}-${newId().replace(/[-_]/g, '').slice(0, 4).toLowerCase()}`;
      await this.db.put('kv', this.device, 'device');
    }
    this.conn = ((await this.db.get('kv', 'conn')) as Conn | undefined) ?? null;
    this.attempt = ((await this.db.get('kv', 'attempt')) as Attempt | undefined) ?? null;
    await this.reload();
    this.setSync({ state: 'off', text: '', pending: await pendingCount(this.db) });
  }

  /** Đọc lại mọi thứ từ máy. Giữ nguyên phiên học nếu danh sách từ không đổi. */
  async reload(): Promise<void> {
    const events = (await this.db.getAll('events')) as LogEvent[];
    this.revs = activeReviews(events);
    this.cards.clear();
    for (const [k, v] of replay(this.fsrs, this.revs)) this.cards.set(k, v);
    const oldWords = this.words;
    this.exams = new Map();
    this.results = [];
    for (const path of await this.db.getAllKeys('docs')) {
      if (!path.endsWith('.json')) continue;
      const data = (await this.db.get('docs', path))!.data;
      if (path === 'words/oxford.json') this.words = data as Word[];
      else if (path === 'words/edits.json') Object.assign(this.edits, data as Edits);
      else if (path === 'mistakes.json') this.mistakes = data as Mistakes;
      else if (path === 'settings.json') this.settings = readSettings(data as SettingsFile);
      else if (path.startsWith('results/')) this.results.push(data as Result);
      else if (path.endsWith('/exam.json')) this.exams.set((data as Exam).id, data as Exam);
    }
    this.results.sort((a, b) => a.t1 - b.t1);
    if (!this.session || oldWords.length !== this.words.length) this.newSession();
  }

  newSession(): void {
    this.session = new Session(this.words, this.edits, this.cards, () => this.revs, this.settings.newPerDay);
  }

  private changed(): void {
    void pendingCount(this.db).then((pending) => this.setSync({ ...this.sync, pending }));
  }

  /** Ghi vào máy trước, rồi mới đổi trạng thái đang hiển thị. */
  async grade(word: Word, g: Grade, dir: Dir, ms: number): Promise<void> {
    const last = this.revs.at(-1)?.t ?? 0;
    const e: RevEvent = { id: newId(), t: Date.now(), k: 'rev', w: word.id, g, dir, ms };
    await addEvent(this.db, e, this.device);
    if (e.t >= last) this.revs.push(e);
    else this.revs = activeReviews([...this.revs, e]);
    if (e.t >= last) this.cards.set(word.id, review(this.fsrs, this.cards.get(word.id), e.t, g));
    else this.recount(word.id);
    this.changed();
  }

  private recount(id: string): void {
    const card = replay(this.fsrs, this.revs.filter((e) => e.w === id)).get(id);
    if (card) this.cards.set(id, card);
    else this.cards.delete(id);
  }

  /** Hoàn tác lượt chấm gần nhất trong ngày. */
  async undo(): Promise<string | null> {
    const last = this.lastToday();
    if (!last) return null;
    await addEvent(this.db, { id: newId(), t: Date.now(), k: 'undo', of: last.id }, this.device);
    this.revs = this.revs.filter((e) => e.id !== last.id);
    this.recount(last.w);
    this.session.redo(last.w);
    this.changed();
    return last.w;
  }
  lastToday(): RevEvent | undefined {
    const e = this.revs.at(-1);
    return e && new Date(e.t).toDateString() === new Date().toDateString() ? e : undefined;
  }

  async edit(id: string, change: Omit<Edit, 'at'>): Promise<void> {
    const next: Edit = { ...this.edits[id], ...change, at: Date.now() };
    await patchMap(this.db, 'words/edits.json', { [id]: next });
    this.edits[id] = next;
    this.changed();
  }

  async setSetting(key: keyof Settings, v: number): Promise<void> {
    this.settings = readSettings(await patchMap<SettingsFile>(this.db, 'settings.json', { [key]: { v, at: Date.now() } }));
    if (key === 'newPerDay') this.newSession();
    this.changed();
  }

  async saveAttempt(a: Attempt | null): Promise<void> {
    this.attempt = a;
    if (a) await this.db.put('kv', a, 'attempt');
    else await this.db.delete('kv', 'attempt');
  }

  async saveResult(r: Result, mistakes: Mistakes): Promise<void> {
    await putDoc(this.db, `results/${r.id}.json`, r);
    if (Object.keys(mistakes).length) this.mistakes = await patchMap(this.db, 'mistakes.json', mistakes);
    this.results = [...this.results.filter((x) => x.id !== r.id), r];
    await this.saveAttempt(null);
    this.changed();
  }

  async setReason(id: string, reason: string): Promise<void> {
    this.mistakes = await patchMap(this.db, 'mistakes.json', { [id]: { ...this.mistakes[id], reason, at: Date.now() } });
    this.changed();
  }

  github(): GitHub | null {
    return this.conn ? new GitHub(this.conn) : null;
  }

  async connect(conn: Conn | null, device: string): Promise<void> {
    this.device = device;
    await this.db.put('kv', device, 'device');
    if (conn?.repo !== this.conn?.repo) await this.db.clear('shas');
    this.conn = conn;
    if (conn) await this.db.put('kv', conn, 'conn');
    else {
      await this.db.delete('kv', 'conn');
      this.setSync({ state: 'off', text: '', pending: this.sync.pending });
    }
  }

  private setSync(s: SyncState): void {
    this.sync = s;
    this.dispatchEvent(new Event('sync'));
  }

  /** Gửi và nhận. Gọi lúc đang chạy thì chạy thêm lượt nữa, để thay đổi mới cũng được gửi. */
  syncNow(): Promise<void> {
    if (!this.conn) return Promise.resolve();
    if (this.running) this.again = true;
    else this.running = this.syncAll().finally(() => (this.running = null));
    return this.running;
  }
  private async syncAll(): Promise<void> {
    do {
      this.again = false;
      await this.runSync();
    } while (this.again && this.conn && this.sync.state === 'ok' && this.sync.pending);
  }

  private async runSync(): Promise<void> {
    const gh = this.github()!;
    this.setSync({ state: 'busy', text: 'Đang đồng bộ', pending: this.sync.pending });
    let state: SyncState['state'] = 'ok';
    let text = '';
    try {
      const changed = await sync(this.db, gh);
      if (changed) {
        await this.reload();
        this.dispatchEvent(new Event('data'));
      }
    } catch (e) {
      state = 'error';
      text = e instanceof GitHubError ? CAUSE_TEXT[e.cause] : `Lỗi khi đồng bộ: ${String(e)}`;
    }
    if (this.conn && gh.expires !== (this.conn.expires ?? null)) {
      this.conn = { ...this.conn, expires: gh.expires };
      await this.db.put('kv', this.conn, 'conn');
    }
    this.setSync({ state, text, pending: await pendingCount(this.db) });
  }
}
