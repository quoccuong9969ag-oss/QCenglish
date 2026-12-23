import { dayStart } from './log';
import type { Choice, Exam, Result } from './exam';

export const REASONS = ['Không biết từ', 'Sai ngữ pháp', 'Nghe không kịp', 'Đọc nhầm', 'Hết giờ', 'Đoán bừa'];
export interface Mistake {
  exam: string;
  q: number;
  /** Số lần làm đúng liên tiếp khi đến hạn. */
  ok: number;
  /** Số lần đã làm sai. */
  bad: number;
  due: number;
  ans: Choice | '';
  reason: string;
  /** Đã ra khỏi sổ; giữ lại dòng để đồng bộ không làm nó sống lại. */
  out: boolean;
  at: number;
}
export type Mistakes = Record<string, Mistake>;

/** Quay lại sau 3, 7, 21 ngày; đúng lần thứ ba thì ra khỏi sổ. */
const STEPS = [3, 7, 21];

/** Các dòng thay đổi trong sổ sau một bài làm. */
export function afterResult(book: Mistakes, exam: Exam, r: Result, now: number): Mistakes {
  const out: Mistakes = {};
  for (const q of r.qs ?? Object.keys(exam.key).map(Number)) {
    const id = `${exam.id}:${q}`;
    const old = book[id];
    const ans = r.ans[q] ?? '';
    if (ans !== exam.key[q]) {
      out[id] = { exam: exam.id, q, ok: 0, bad: (old?.bad ?? 0) + 1, due: dayStart(now, STEPS[0]), ans, reason: old?.reason ?? '', out: false, at: now };
    } else if (old && !old.out && old.due <= now) {
      const ok = old.ok + 1;
      out[id] = ok >= STEPS.length ? { ...old, ok, out: true, at: now } : { ...old, ok, due: dayStart(now, STEPS[ok]), at: now };
    }
  }
  return out;
}

export const dueMistakes = (book: Mistakes, now: number): Mistake[] =>
  Object.values(book).filter((m) => !m.out && m.due <= now).sort((a, b) => a.due - b.due || a.exam.localeCompare(b.exam) || a.q - b.q);
