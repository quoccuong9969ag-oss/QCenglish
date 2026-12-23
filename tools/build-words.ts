// Dựng words/oxford.json trong kho dữ liệu từ hai PDF Oxford và các file nghĩa đã soạn.
// node tools/build-words.ts <oxford-3000.pdf> <oxford-5000.pdf> <kho-dữ-liệu>
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dictionary } from 'cmu-pronouncing-dictionary';
import type { Word } from '../src/core/words.ts';
import { lookup } from './ipa.ts';
import { joinLines, parseEntry } from './parse-oxford.ts';
import { pdfLines } from './pdf-text.ts';

export interface Sense { vi: [string, string][]; ex: string; exvi: string; ipa: string }

/** Mỗi dòng: mã | loại=nghĩa, nghĩa; loại=nghĩa | câu ví dụ | bản dịch | phiên âm (nếu cần sửa). */
export function parseSense(line: string): [string, Sense] {
  const [id, vi, ex = '', exvi = '', ipa = ''] = line.split('|').map((s) => s.trim());
  const pairs = (vi ?? '').split(';').map((s) => s.trim()).filter(Boolean).map((s) => {
    const at = s.indexOf('=');
    if (at < 1) throw new Error(`Thiếu loại từ: ${line}`);
    return [s.slice(0, at).trim(), s.slice(at + 1).trim()] as [string, string];
  });
  if (!id || !pairs.length || pairs.some((p) => !p[1])) throw new Error(`Dòng nghĩa hỏng: ${line}`);
  return [id, { vi: pairs, ex, exvi, ipa: ipa && `/${ipa.replaceAll('/', '')}/` }];
}

export function readSenses(data: string): Map<string, Sense> {
  const dir = join(data, 'words/senses');
  const out = new Map<string, Sense>();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.txt')).sort())
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const [id, s] = parseSense(line);
      if (out.has(id)) throw new Error(`Trùng mã ${id} trong ${f}`);
      out.set(id, s);
    }
  return out;
}

const slug = (w: string) => w.split(',')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

export async function readLists(pdf3000: string, pdf5000: string): Promise<Omit<Word, 'vi' | 'src' | 'ex' | 'exvi' | 'exsrc'>[]> {
  const seen = new Map<string, number>();
  const out = [];
  for (const [file, list, want] of [[pdf3000, 3000, 3003], [pdf5000, 5000, 2000]] as const) {
    const entries = joinLines((await pdfLines(file)).flat()).map(parseEntry);
    if (entries.length !== want) throw new Error(`${file}: đọc được ${entries.length} mục, cần ${want}`);
    for (const e of entries) {
      e.w = e.w.replaceAll('’', "'").replace('™', '');
      const s = slug(e.w);
      const n = (seen.get(s) ?? 0) + 1;
      seen.set(s, n);
      out.push({ id: `${s}-${n}`, w: e.w, note: e.note, pos: e.pos, lv: e.lv, list, ipa: lookup(dictionary, e.w) });
    }
  }
  return out;
}

if (import.meta.main) {
  const [a, b, data] = process.argv.slice(2);
  const lists = await readLists(a, b);
  const senses = readSenses(data);
  const words: Word[] = [];
  const problems: string[] = [];
  const ids = new Set(lists.map((w) => w.id));
  for (const id of senses.keys()) if (!ids.has(id)) problems.push(`${id}: nghĩa không khớp mục nào`);
  for (const w of lists) {
    const s = senses.get(w.id);
    if (!s) {
      problems.push(`${w.id}: thiếu nghĩa`);
      continue;
    }
    const kinds = new Set(w.pos.map((p) => p[0]));
    for (const [p, vi] of s.vi) {
      if (!kinds.has(p)) problems.push(`${w.id}: không có loại từ ${p}`);
      if (vi.length >= 60) problems.push(`${w.id}: nghĩa dài ${vi.length} ký tự`);
    }
    for (const k of kinds) if (!s.vi.some((x) => x[0] === k)) problems.push(`${w.id}: thiếu nghĩa cho ${k}`);
    const n = s.ex.split(/\s+/).filter(Boolean).length;
    if (s.ex && (n < 3 || n > 14 || !s.exvi)) problems.push(`${w.id}: câu ví dụ ${n} từ hoặc thiếu bản dịch`);
    if (s.ex && !s.ex.toLowerCase().includes(w.w.split(',')[0].toLowerCase())) problems.push(`${w.id}: câu ví dụ không chứa từ`);
    words.push({ id: w.id, w: w.w, note: w.note, pos: w.pos, lv: w.lv, list: w.list, ipa: s.ipa || w.ipa, vi: s.vi, src: 'ai', ex: s.ex, exvi: s.exvi, exsrc: s.ex ? 'ai' : '' });
  }
  const count = (f: (w: Word) => boolean) => words.filter(f).length;
  console.log(`Mục có nghĩa: ${count((w) => w.list === 3000)}/3003 và ${count((w) => w.list === 5000)}/2000. Có phiên âm ${count((w) => !!w.ipa)}, có ví dụ ${count((w) => !!w.ex)}.`);
  const real = problems.filter((p) => !p.endsWith('thiếu nghĩa'));
  console.log(real.slice(0, 40).join('\n'));
  if (real.length) process.exitCode = 1;
  mkdirSync(join(data, 'words'), { recursive: true });
  // Một mục một dòng để Git so khác biệt dễ hơn.
  writeFileSync(join(data, 'words/oxford.json'), `[\n${words.map((w) => JSON.stringify(w)).join(',\n')}\n]\n`);
}
