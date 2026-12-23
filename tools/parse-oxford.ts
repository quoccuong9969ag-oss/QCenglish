import type { Level } from '../src/core/words.ts';

export interface Entry { w: string; no: number; note: string; pos: [string, Level][]; lv: Level }

const POS: [RegExp, string][] = [
  [/^indefinite article/, 'indefinite article'],
  [/^definite article/, 'definite article'],
  [/^infinitive marker/, 'infinitive marker'],
  [/^modal v\./, 'modal v'],
  [/^auxiliary v\./, 'auxiliary v'],
  [/^(noun|n)\./, 'n'],
  [/^v\./, 'v'],
  [/^adj\./, 'adj'],
  [/^adv\./, 'adv'],
  [/^prep\./, 'prep'],
  [/^conj\./, 'conj'],
  [/^pron\./, 'pron'],
  [/^det\./, 'det'],
  [/^exclam\./, 'exclam'],
  [/^number/, 'number'],
];
const START = /\s(?=(?:(?:indefinite|definite) article|infinitive marker|(?:modal|auxiliary) v\.|(?:noun|n|v|adj|adv|prep|conj|pron|det|exclam)\.|number\b))/;
const NOISE = [/^it includes an additional 2000 words/, /^The Oxford (3|5)000/, /Oxford University Press/, /^\d+\s*\/\s*\d+$/];

/** Nối các dòng cho tới khi gặp cấp độ ở cuối dòng. */
export function joinLines(lines: string[]): string[] {
  const out: string[] = [];
  let cur = '';
  for (const raw of lines) {
    const line = raw.replace(/\s+/g, ' ').trim();
    if (!line || NOISE.some((r) => r.test(line))) continue;
    cur = cur ? `${cur} ${line}` : line;
    if (/\b[ABC][12]$/.test(cur)) {
      out.push(cur);
      cur = '';
    }
  }
  if (cur) throw new Error(`Dòng cuối không có cấp độ: ${cur}`);
  return out;
}

/** Tách một mục: "like (similar) prep. A1", "double adj., det., pron., v. A2, adv. B1". */
export function parseEntry(text: string): Entry {
  let head = text;
  let note = '';
  const paren = text.match(/^(.*?)\s*\((.+?)\)\s*(.*)$/);
  let tail: string;
  if (paren && !START.test(` ${paren[1]}`)) {
    [, head, note, tail] = paren;
  } else {
    const at = text.search(START);
    if (at < 0) throw new Error(`Không thấy loại từ: ${text}`);
    head = text.slice(0, at);
    tail = text.slice(at + 1);
  }
  const no = head.match(/^(.*\D)(\d)$/);
  const pos: [string, Level][] = [];
  let open: string[] = [];
  let rest = tail.trim();
  while (rest) {
    const level = rest.match(/^([ABC][12])\b/);
    const kind = POS.find(([r]) => r.test(rest));
    if (level) {
      if (!open.length) throw new Error(`Cấp độ không có loại từ: ${text}`);
      pos.push(...open.map((p) => [p, level[1] as Level] as [string, Level]));
      open = [];
      rest = rest.slice(2);
    } else if (kind) {
      open.push(kind[1]);
      rest = rest.replace(kind[0], '');
    } else throw new Error(`Không hiểu “${rest}” trong: ${text}`);
    rest = rest.replace(/^[\s,/]+/, '');
  }
  if (open.length) throw new Error(`Loại từ thiếu cấp độ: ${text}`);
  const lv = pos.map((p) => p[1]).sort()[0];
  // PDF viết hoa nhầm mục đầu tiên của danh sách 5000.
  if (head === 'Abolish') head = 'abolish';
  return { w: (no?.[1] ?? head).trim(), no: no ? Number(no[2]) : 0, note, pos, lv };
}
