export type Dir = 'en' | 'vi';
export type Grade = 1 | 2 | 3 | 4;
export interface RevEvent { id: string; t: number; k: 'rev'; w: string; g: Grade; dir: Dir; ms: number }
export interface UndoEvent { id: string; t: number; k: 'undo'; of: string }
export type LogEvent = RevEvent | UndoEvent;

export function byTime(a: LogEvent, b: LogEvent): number {
  return a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Các lượt chấm còn hiệu lực, theo thời gian, đã bỏ lượt trùng và lượt bị hoàn tác. */
export function activeReviews(events: Iterable<LogEvent>): RevEvent[] {
  const undone = new Set<string>();
  const revs = new Map<string, RevEvent>();
  for (const e of events) {
    if (e.k === 'undo') undone.add(e.of);
    else revs.set(e.id, e);
  }
  return [...revs.values()].filter((e) => !undone.has(e.id)).sort(byTime);
}

export function serialize(e: LogEvent): string {
  return JSON.stringify(
    e.k === 'rev'
      ? { id: e.id, t: e.t, k: e.k, w: e.w, g: e.g, dir: e.dir, ms: e.ms }
      : { id: e.id, t: e.t, k: e.k, of: e.of },
  );
}

function isEvent(x: unknown): x is LogEvent {
  if (typeof x !== 'object' || x === null) return false;
  const e = x as Record<string, unknown>;
  if (typeof e.id !== 'string' || typeof e.t !== 'number') return false;
  if (e.k === 'undo') return typeof e.of === 'string';
  return e.k === 'rev' && typeof e.w === 'string' && [1, 2, 3, 4].includes(e.g as number);
}

/** Dòng hỏng được bỏ qua khi đọc, nhưng không bao giờ bị xóa khỏi file (xem appendLines). */
export function parseLog(text: string): LogEvent[] {
  const out: LogEvent[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const e: unknown = JSON.parse(line);
      if (isEvent(e)) out.push(e);
    } catch {
      /* dòng ghi dở */
    }
  }
  return out;
}

/** Ghi thêm các sự kiện chưa có vào cuối file, giữ nguyên mọi dòng cũ. */
export function appendLines(text: string, events: LogEvent[]): string {
  const have = new Set(parseLog(text).map((e) => e.id));
  const fresh = events.filter((e) => !have.has(e.id)).sort(byTime);
  if (!fresh.length) return text;
  const head = text && !text.endsWith('\n') ? `${text}\n` : text;
  return head + fresh.map(serialize).join('\n') + '\n';
}

export function monthOf(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export const logPath = (t: number, device: string): string => `log/${monthOf(t)}/${device}.jsonl`;

/** 0 giờ của ngày chứa t, lệch thêm `add` ngày, theo giờ của máy. */
export function dayStart(t: number, add = 0): number {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime();
}

export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(9));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_');
}
