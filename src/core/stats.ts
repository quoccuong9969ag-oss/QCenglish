import { State, type FSRS } from 'ts-fsrs';
import { grade, PARTS, type Exam, type PartNo, type Result } from './exam';
import { review, type Card } from './fsrs';
import { dayStart, type RevEvent } from './log';

/** Số ngày học liên tiếp. Hôm nay chưa học thì chuỗi tính đến hôm qua vẫn còn. */
export function streak(revs: RevEvent[], results: Result[], now: number): number {
  const days = new Set([...revs.map((e) => dayStart(e.t)), ...results.map((r) => dayStart(r.t1))]);
  let back = days.has(dayStart(now)) ? 0 : 1;
  let n = 0;
  while (days.has(dayStart(now, -back))) n++, back++;
  return n;
}

export interface Retention { right: number; total: number }

/** Tỷ lệ nhớ: chỉ tính thẻ đã qua giai đoạn học, trong 30 ngày gần nhất. */
export function retention(f: FSRS, revs: RevEvent[], now: number): Retention {
  const from = dayStart(now, -29);
  const cards = new Map<string, Card>();
  const out = { right: 0, total: 0 };
  for (const e of revs) {
    const c = cards.get(e.w);
    if (c?.state === State.Review && e.t >= from) {
      out.total++;
      if (e.g > 1) out.right++;
    }
    cards.set(e.w, review(f, c, e.t, e.g));
  }
  return out;
}

/** Số lượt ôn mỗi ngày, `days` ngày gần nhất, ngày cũ đứng trước. */
export function perDay(revs: RevEvent[], now: number, days = 30): { day: number; n: number }[] {
  const count = new Map<number, number>();
  for (const e of revs) count.set(dayStart(e.t), (count.get(dayStart(e.t)) ?? 0) + 1);
  return Array.from({ length: days }, (_, i) => {
    const day = dayStart(now, i - days + 1);
    return { day, n: count.get(day) ?? 0 };
  });
}

/** Tỷ lệ đúng theo Part, cộng mọi bài làm trừ các lượt làm lại câu sai. */
export function byPart(results: Result[], exams: Map<string, Exam>): { no: PartNo; name: string; right: number; total: number }[] {
  const sum = PARTS.map((p) => ({ no: p.no, name: p.name, right: 0, total: 0 }));
  for (const r of results) {
    const e = exams.get(r.exam);
    if (!e || r.mode === 'redo') continue;
    const s = grade(e.key, r.ans, r.qs ?? Object.keys(e.key).map(Number));
    for (const row of sum) {
      row.right += s.byPart[row.no]?.right ?? 0;
      row.total += s.byPart[row.no]?.total ?? 0;
    }
  }
  return sum;
}
