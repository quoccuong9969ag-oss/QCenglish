// Chặn đưa nội dung riêng tư vào kho công khai. Chạy trước mỗi lần push và trong GitHub Actions.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ICON = /^public\/icon-\d+\.png$/;
const TOKEN = /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/;
const DATA = /(^|\/)(oxford\.json|edits\.json|mistakes\.json|settings\.json|exam\.json|[^/]+\.jsonl)$|^(log|results|exams|words)\//;
const MAX = 50;

/** Chuỗi dài nhất các từ đơn đứng liền nhau, ngăn bởi xuống dòng, dấu phẩy, chấm phẩy, gạch đứng hoặc tab. */
export function longestWordList(text: string): number {
  let best = 0;
  let run = 0;
  for (const raw of text.split(/[\n,;|\t]/)) {
    const item = raw.trim().replace(/^[-*\d.\s["'`]+|["'`\]\s]+$/g, '');
    if (!item) continue;
    run = /^[a-z][a-z'-]{1,20}$/i.test(item) ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function problems(path: string, bytes: Buffer): string[] {
  const out: string[] = [];
  if (/\.(pdf|mp3|wav|m4a|zip|docx?|xlsx?)$/i.test(path) || bytes.subarray(0, 5).toString() === '%PDF-' || bytes.subarray(0, 3).toString() === 'ID3') out.push('file PDF, âm thanh hoặc nén');
  if (DATA.test(path)) out.push('file của QCenglish-data');
  if (bytes.includes(0)) {
    if (!ICON.test(path)) out.push('file nhị phân');
    return out;
  }
  const text = bytes.toString('utf8');
  if (TOKEN.test(text)) out.push('chuỗi giống mã truy cập GitHub');
  if (path === 'package-lock.json') return out;
  const entries = Math.max(text.match(/["']?\bw["']?\s*:\s*["']/g)?.length ?? 0, text.match(/\b(n|v|adj|adv)\.,?.{0,20}\b[ABC][12]\b/g)?.length ?? 0);
  if (entries > MAX || longestWordList(text) > MAX) out.push(`danh sách trên ${MAX} từ`);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard']).toString().split('\0').filter((f) => f && existsSync(f));
  const bad = files.flatMap((f) => problems(f, readFileSync(f)).map((p) => `${f}: ${p}`));
  if (bad.length) {
    console.error(`check-leak chặn:\n${bad.join('\n')}`);
    process.exit(1);
  }
  console.log(`check-leak: ${files.length} file sạch`);
}
