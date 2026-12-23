import { createEmptyCard, fsrs, State, type Card, type FSRS } from 'ts-fsrs';
import { activeReviews, dayStart, type Dir, type Grade, type LogEvent, type RevEvent } from './log';
import { LEVELS, type Edits, type Word } from './words';

export { State, type Card };

const MAX_DAYS = 365;

export function scheduler(fuzz: boolean): FSRS {
  return fsrs({ request_retention: 0.9, maximum_interval: MAX_DAYS, enable_fuzz: fuzz, learning_steps: ['1m', '10m'], relearning_steps: ['10m'] });
}

export function review(f: FSRS, card: Card | undefined, t: number, g: Grade): Card {
  const next = f.next(card ?? createEmptyCard(new Date(t)), new Date(t), g).card;
  // ts-fsrs cộng thêm 1–2 ngày để Khó < Nhớ < Dễ, nên có thể vượt mức tối đa.
  if (next.scheduled_days <= MAX_DAYS) return next;
  return { ...next, scheduled_days: MAX_DAYS, due: new Date(t + MAX_DAYS * 86_400_000) };
}

/** Trạng thái mọi thẻ, luôn tính lại được từ nhật ký. */
export function replay(f: FSRS, events: Iterable<LogEvent>): Map<string, Card> {
  const cards = new Map<string, Card>();
  for (const e of activeReviews(events)) cards.set(e.w, review(f, cards.get(e.w), e.t, e.g));
  return cards;
}

export function dueTimes(f: FSRS, card: Card | undefined, t: number): Record<Grade, number> {
  const due = (g: Grade) => review(f, card, t, g).due.getTime();
  return { 1: due(1), 2: due(2), 3: due(3), 4: due(4) };
}

const isLearning = (c: Card) => c.state === State.Learning || c.state === State.Relearning;

export interface Step { kind: 'preview' | 'ask'; word: Word; dir: Dir }

/** Từ mới xem trước phải cách lần hỏi ít nhất ngần này thẻ khác. */
const GAP = 2;

/**
 * Hàng đợi của một phiên học.
 * Thứ tự: thẻ đang học đến hạn, thẻ ôn đến hạn trong ngày, từ mới từ A1 đến C1.
 */
export class Session {
  private byId = new Map<string, Word>();
  private fresh: Word[];
  private previewed = new Map<string, number>();
  private shown = 0;
  private again: string | null = null;

  constructor(words: Word[], private edits: Edits, private cards: Map<string, Card>, private revs: () => RevEvent[], private newPerDay: number) {
    for (const w of words) this.byId.set(w.id, w);
    this.fresh = words
      .map((w, i) => ({ w, i }))
      .sort((a, b) => a.w.list - b.w.list || LEVELS.indexOf(a.w.lv) - LEVELS.indexOf(b.w.lv) || a.i - b.i)
      .map((x) => x.w);
  }

  private known(id: string): boolean {
    return this.edits[id]?.known === true;
  }

  /** Số từ học lần đầu trong ngày. */
  private startedToday(now: number): number {
    const from = dayStart(now);
    const first = new Map<string, number>();
    for (const e of this.revs()) if (!first.has(e.w)) first.set(e.w, e.t);
    let n = 0;
    for (const t of first.values()) if (t >= from) n++;
    return n;
  }

  private newLeft(now: number): Word[] {
    const pending = [...this.previewed.keys()].filter((id) => !this.cards.has(id) && !this.known(id));
    const room = this.newPerDay - this.startedToday(now) - pending.length;
    if (room <= 0) return [];
    const out: Word[] = [];
    for (const w of this.fresh) {
      if (out.length >= room) break;
      if (!this.cards.has(w.id) && !this.known(w.id) && !this.previewed.has(w.id)) out.push(w);
    }
    return out;
  }

  private due(now: number): { learning: string[]; review: string[] } {
    const end = dayStart(now, 1);
    const learning: [string, number][] = [];
    const rev: [string, number][] = [];
    for (const [id, c] of this.cards) {
      if (!this.byId.has(id) || this.known(id)) continue;
      const due = c.due.getTime();
      if (isLearning(c)) {
        if (due <= now) learning.push([id, due]);
      } else if (due < end) rev.push([id, due]);
    }
    const ids = (a: [string, number][]) => a.sort((x, y) => x[1] - y[1]).map((x) => x[0]);
    return { learning: ids(learning), review: ids(rev) };
  }

  private ask(id: string): Step {
    const reps = this.cards.get(id)?.reps ?? 0;
    return { kind: 'ask', word: this.byId.get(id)!, dir: reps % 2 ? 'vi' : 'en' };
  }

  next(now: number): Step | null {
    if (this.again && this.byId.has(this.again)) return this.ask(this.again);
    const waiting = [...this.previewed].filter(([id]) => !this.cards.has(id) && !this.known(id));
    const { learning, review: rev } = this.due(now);
    if (learning.length) return this.ask(learning[0]);
    const ready = waiting.find(([, at]) => this.shown - at >= GAP);
    if (ready) return this.ask(ready[0]);
    if (rev.length) return this.ask(rev[0]);
    const [w] = this.newLeft(now);
    if (w) return { kind: 'preview', word: w, dir: 'en' };
    return waiting.length ? this.ask(waiting[0][0]) : null;
  }

  /** Gọi sau khi người học xem xong thẻ giới thiệu hoặc chấm xong một thẻ. */
  done(step: Step): void {
    this.shown++;
    this.again = null;
    if (step.kind === 'preview') this.previewed.set(step.word.id, this.shown);
  }

  /** Sau khi hoàn tác, thẻ đó được hỏi lại ngay. */
  redo(id: string): void {
    this.again = id;
    if (!this.cards.has(id)) this.previewed.set(id, this.shown);
  }

  left(now: number): number {
    const d = this.due(now);
    const waiting = [...this.previewed.keys()].filter((id) => !this.cards.has(id) && !this.known(id)).length;
    return d.learning.length + d.review.length + waiting + this.newLeft(now).length;
  }

  /** Giờ của thẻ tiếp theo khi hiện tại không còn thẻ nào. */
  nextDue(): number | null {
    let min: number | null = null;
    for (const [id, c] of this.cards) {
      if (!this.byId.has(id) || this.known(id)) continue;
      const t = c.due.getTime();
      if (min === null || t < min) min = t;
    }
    return min;
  }
}
