export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export interface Word {
  id: string;
  w: string;
  note: string;
  pos: [string, Level][];
  lv: Level;
  list: 3000 | 5000;
  ipa: string;
  vi: [string, string][];
  src: 'wikt' | 'ai';
  ex: string;
  exvi: string;
  exsrc: '' | 'tatoeba' | 'ai';
}

export interface Edit { vi?: [string, string][]; known?: boolean; at: number }
export type Edits = Record<string, Edit>;

export const meaning = (w: Word, edits: Edits): [string, string][] => edits[w.id]?.vi ?? w.vi;

/** Chữ thường, không dấu, để tìm "sach" ra "sách". */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
}

export type Status = 'new' | 'learning' | 'known';
export interface Filter { q: string; level: Level | ''; status: Status | '' }

export class WordIndex {
  private rows: { w: Word; en: string; vi: string }[];
  constructor(words: Word[], private edits: Edits, private learning: (id: string) => boolean) {
    this.rows = words.map((w) => ({ w, en: w.w.toLowerCase(), vi: fold(meaning(w, edits).map((m) => m[1]).join(' ; ')) }));
  }
  status(id: string): Status {
    return this.edits[id]?.known ? 'known' : this.learning(id) ? 'learning' : 'new';
  }
  /** Từ khớp đầu đứng trước, rồi khớp giữa từ, rồi khớp nghĩa tiếng Việt. */
  search(f: Filter): Word[] {
    const q = fold(f.q);
    const tiers: Word[][] = [[], [], [], []];
    for (const r of this.rows) {
      if (f.level && r.w.lv !== f.level) continue;
      if (f.status && this.status(r.w.id) !== f.status) continue;
      const tier = !q || r.en === q ? 0 : r.en.startsWith(q) ? 1 : r.en.includes(q) ? 2 : r.vi.includes(q) ? 3 : -1;
      if (tier >= 0) tiers[tier].push(r.w);
    }
    return tiers.flat();
  }
}

/** Mã từ cho đường dẫn của trang Oxford. */
export const oxfordUrl = (w: string): string =>
  `https://www.oxfordlearnersdictionaries.com/us/definition/english/${encodeURIComponent(w.toLowerCase().replace(/['’.]/g, '').replace(/\s+/g, '-'))}`;

export function sameAnswer(typed: string, w: string): boolean {
  const n = (s: string) => s.toLowerCase().replace(/’/g, "'").replace(/[^\p{L}\p{N}' -]/gu, '').replace(/[\s-]+/g, ' ').trim();
  const t = n(typed);
  return t !== '' && w.split(',').some((v) => n(v) === t);
}
