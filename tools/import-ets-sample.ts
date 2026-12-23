// Đưa đề mẫu ETS vào kho dữ liệu: PDF, đáp án và lời thoại. Không ghi gì vào kho code.
// node tools/import-ets-sample.ts <đề-mẫu-ets.pdf> <kho-dữ-liệu>
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseKey, type Exam, type ScriptBlock } from '../src/core/exam.ts';
import { pdfLines } from './pdf-text.ts';

/** Rút lời thoại. `(W-Am)` là người nói, `[5 seconds]` là khoảng nghỉ, số đứng đầu dòng là câu hỏi. */
export function parseScript(lines: string[]): ScriptBlock[] {
  const blocks: ScriptBlock[] = [];
  let cur: ScriptBlock | null = null;
  const text = lines.map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l && !/^TOEIC Sample Form Script$|^- ?\d+ ?-$/.test(l)).join(' ');
  // Mỗi lượt nói: số câu (nếu có), người nói, rồi lời cho tới lượt kế tiếp.
  for (const m of text.matchAll(/(?:(\d{1,3})\. ?)?\(([NMW])(?:-[A-Z][a-z])? ?\) ?(.*?)(?=\s?(?:\d{1,3}\. ?)?\([NMW](?:-[A-Z][a-z])? ?\)|$)/g)) {
    const q = m[1] ? Number(m[1]) : 0;
    const who = m[2];
    const said = m[3].replace(/\/\//g, '');
    const group = said.match(/^Questions (\d+) through (\d+) refer/);
    if (group) {
      cur = { q: [], lines: [] };
      for (let i = Number(group[1]); i <= Number(group[2]); i++) cur.q.push(i);
      blocks.push(cur);
    } else if (q && !cur?.q.includes(q)) {
      cur = { q: [q], lines: [] };
      blocks.push(cur);
    } else if (/^(PART|Now |Go on|This is the end|Look at the example)/.test(said)) {
      cur = null;
    }
    if (!cur) continue;
    const pause = said.match(/\[(\d+) seconds\]/);
    // Mỗi lựa chọn (A) (B) (C) (D) một dòng để đọc có ngắt.
    for (const s of said.replace(/\[\d+ seconds\].*$/, '').split(/\s(?=\([A-D]\) )/)) {
      const t = s.replace(/\s*…\s*/g, '… ').trim();
      if (t) cur.lines.push([who, q && cur.q.length > 1 ? `Number ${q}. ${t}` : t]);
    }
    if (pause) cur.lines.push(['P', pause[1]]);
  }
  return blocks;
}

if (import.meta.main) {
  const [file, data] = process.argv.slice(2);
  const pages = await pdfLines(file);
  const keyPage = pages.findIndex((p) => p.join(' ').includes('Correct Answers'));
  const first = pages.findIndex((p) => p.join(' ').includes('Sample Form Script'));
  const { key } = parseKey((pages[keyPage].join(' ').match(/\b\d{1,3}\s+[A-D]\b/g) ?? []).join(' '));
  if (Object.keys(key).length !== 60) throw new Error(`Đọc được ${Object.keys(key).length} đáp án, cần 60`);
  const script = parseScript(pages.slice(first, keyPage).flat());
  const listening = Object.keys(key).map(Number).filter((q) => q <= 100);
  const have = script.flatMap((b) => b.q);
  if (JSON.stringify(have) !== JSON.stringify(listening)) throw new Error(`Lời thoại có câu ${have.join(' ')}, cần ${listening.join(' ')}`);
  const exam: Exam = { id: 'ets-mau', title: 'Đề mẫu ETS', pdf: 'de.pdf', pages: [1, first], mins: { L: 15, R: 25 }, key, audio: [], script, scale: null };
  const dir = join(data, 'exams/ets-mau');
  mkdirSync(dir, { recursive: true });
  copyFileSync(file, join(dir, 'de.pdf'));
  writeFileSync(join(dir, 'exam.json'), `${JSON.stringify(exam, null, 1)}\n`);
  console.log(`60 đáp án, ${script.length} đoạn lời thoại, trang 1–${first}`);
}
