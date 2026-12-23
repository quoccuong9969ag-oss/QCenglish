export type Choice = 'A' | 'B' | 'C' | 'D';
export type PartNo = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface ScriptBlock { q: number[]; lines: [string, string][] }
export type ScaleTable = Record<string, number | string>;
export interface Exam {
  id: string;
  title: string;
  pdf: string;
  pages: [number, number];
  mins: { L: number; R: number };
  key: Record<string, Choice>;
  audio: { file: string; part: number }[];
  script: ScriptBlock[];
  scale: { L: ScaleTable; R: ScaleTable } | null;
}
export type Mode = 'full' | 'part' | 'redo';
export interface Result {
  id: string;
  exam: string;
  mode: Mode;
  part?: PartNo;
  t0: number;
  t1: number;
  ans: Record<string, Choice>;
  flag: number[];
  /** Các câu có trong lượt làm; thiếu nghĩa là cả đề. */
  qs?: number[];
  right: number;
  total: number;
}
export interface Attempt {
  id: string;
  exam: string;
  mode: Mode;
  part?: PartNo;
  qs: number[];
  t0: number;
  /** Lúc chuyển sang Reading sớm; null nghĩa là chưa chuyển. */
  tR: number | null;
  ans: Record<string, Choice>;
  flag: number[];
  /** Vị trí MP3 đang phát khi thi. */
  audio: { i: number; at: number };
}

export const PARTS: { no: PartNo; name: string; from: number; to: number }[] = [
  { no: 1, name: 'Mô tả tranh', from: 1, to: 6 },
  { no: 2, name: 'Hỏi – đáp', from: 7, to: 31 },
  { no: 3, name: 'Hội thoại', from: 32, to: 70 },
  { no: 4, name: 'Bài nói', from: 71, to: 100 },
  { no: 5, name: 'Hoàn thành câu', from: 101, to: 130 },
  { no: 6, name: 'Hoàn thành đoạn văn', from: 131, to: 146 },
  { no: 7, name: 'Đọc hiểu', from: 147, to: 200 },
];
export const partOf = (q: number): PartNo => PARTS.find((p) => q >= p.from && q <= p.to)?.no ?? 7;
export const isListening = (q: number): boolean => q <= 100;
export const choicesFor = (q: number): Choice[] => (partOf(q) === 2 ? ['A', 'B', 'C'] : ['A', 'B', 'C', 'D']);
export const questionsOf = (e: Exam): number[] => Object.keys(e.key).map(Number).sort((a, b) => a - b);

export interface KeyReport { key: Record<string, Choice>; missing: number[]; dup: number[]; bad: string[] }

/** Đọc đáp án dán vào: "1A 2C", "1. A", "1 - A" hoặc chuỗi 200 chữ cái liền nhau. */
export function parseKey(text: string): KeyReport {
  const key: Record<string, Choice> = {};
  const dup = new Set<number>();
  const bad: string[] = [];
  const letters = text.replace(/\s+/g, '').toUpperCase();
  if (/^[A-D]{10,}$/.test(letters)) {
    [...letters].slice(0, 200).forEach((c, i) => (key[i + 1] = c as Choice));
    if (letters.length > 200) bad.push(`thừa ${letters.length - 200} chữ cái`);
  } else {
    const rest = text.replace(/(\d{1,3})\s*[.):\-–]?\s*\(?([A-Da-d])\)?(?![A-Za-z])/g, (_, n: string, c: string) => {
      const q = Number(n);
      if (q < 1 || q > 200) bad.push(`${n}${c}`);
      else if (key[q]) dup.add(q);
      else key[q] = c.toUpperCase() as Choice;
      return ' ';
    });
    bad.push(...(rest.match(/[^\s,;|.]+/g) ?? []));
  }
  for (const [q, c] of Object.entries(key)) if (!choicesFor(Number(q)).includes(c)) bad.push(`${q}${c}`);
  const nums = Object.keys(key).map(Number);
  const missing: number[] = [];
  if (nums.length) for (let q = Math.min(...nums); q <= Math.max(...nums); q++) if (!key[q]) missing.push(q);
  return { key, missing, dup: [...dup].sort((a, b) => a - b), bad };
}

/** Bảng quy đổi, mỗi dòng "số câu đúng  điểm", nhận cả khoảng: "96-100  475-495". */
export function parseScale(text: string): ScaleTable | null {
  const out: ScaleTable = {};
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?[\s:=]+(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/);
    if (!m) continue;
    const [a, b] = [Number(m[1]), Number(m[2] ?? m[1])].sort((x, y) => x - y);
    for (let i = a; i <= Math.min(b, 100); i++) out[i] = m[4] ? `${m[3]}–${m[4]}` : Number(m[3]);
  }
  return Object.keys(out).length ? out : null;
}

export interface Score { right: number; total: number; byPart: Partial<Record<PartNo, { right: number; total: number }>>; L: number; R: number }

export function grade(key: Record<string, Choice>, ans: Record<string, Choice>, qs: number[]): Score {
  const s: Score = { right: 0, total: qs.length, byPart: {}, L: 0, R: 0 };
  for (const q of qs) {
    const p = (s.byPart[partOf(q)] ??= { right: 0, total: 0 });
    p.total++;
    if (key[q] && ans[q] === key[q]) {
      p.right++;
      s.right++;
      if (isListening(q)) s.L++;
      else s.R++;
    }
  }
  return s;
}

/** Điểm quy đổi, chỉ khi đề có bảng và là bài thi đủ. */
export function scaled(e: Exam, s: Score): { L: string; R: string; total: string } | null {
  const l = e.scale?.L[s.L];
  const r = e.scale?.R[s.R];
  if (l === undefined || r === undefined) return null;
  const range = (v: number | string) => {
    const [a, b] = String(v).split('–').map(Number);
    return [a, b ?? a];
  };
  const [a, b] = range(l);
  const [c, d] = range(r);
  return { L: String(l), R: String(r), total: a + c === b + d ? String(a + c) : `${a + c}–${b + d}` };
}

export interface Clock { phase: 'L' | 'R' | 'free' | 'over'; left: number; end: number }

/** Đồng hồ tính theo giờ thật, nên đóng trang rồi mở lại vẫn đúng. */
export function clock(a: Attempt, e: Exam, now: number): Clock {
  if (a.mode !== 'full') return { phase: 'free', left: now - a.t0, end: Infinity };
  const autoR = a.t0 + e.mins.L * 60_000;
  const tR = a.tR === null ? autoR : Math.min(a.tR, autoR);
  const end = tR + e.mins.R * 60_000;
  if (now >= end) return { phase: 'over', left: 0, end };
  return now < tR ? { phase: 'L', left: tR - now, end } : { phase: 'R', left: end - now, end };
}

/** Khi thi đủ, chỉ được sửa câu của phần đang làm. */
export function canAnswer(a: Attempt, e: Exam, q: number, now: number): boolean {
  const c = clock(a, e, now);
  if (c.phase === 'over') return false;
  return c.phase === 'free' || (c.phase === 'L') === isListening(q);
}

export function finish(a: Attempt, e: Exam, now: number): Result {
  const s = grade(e.key, a.ans, a.qs);
  const t1 = Math.min(now, clock(a, e, now).end);
  return { id: a.id, exam: a.exam, mode: a.mode, ...(a.part ? { part: a.part } : {}), t0: a.t0, t1, ans: a.ans, flag: a.flag, qs: a.qs, right: s.right, total: s.total };
}
