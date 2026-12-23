// JS lần tải đầu phải dưới 200 KB nén, chưa tính PDF.js.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 200 * 1024;
const js = readdirSync('dist/assets').filter((f) => f.endsWith('.js') && !f.startsWith('pdf'));
const total = js.reduce((s, f) => s + gzipSync(readFileSync(`dist/assets/${f}`)).length, 0);
console.log(`check-size: toàn bộ JS trừ PDF.js ${(total / 1024).toFixed(1)} KB nén`);
if (total > LIMIT) {
  console.error('Vượt 200 KB');
  process.exit(1);
}
