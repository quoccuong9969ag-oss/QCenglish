// In lô mục từ tiếp theo chưa có nghĩa, để AI viết code soạn vào words/senses/<số>.txt.
// node tools/pick-senses.ts <oxford-3000.pdf> <oxford-5000.pdf> <kho-dữ-liệu> [số mục]
import { readLists, readSenses } from './build-words.ts';

const [a, b, data, n = '200'] = process.argv.slice(2);
const senses = readSenses(data);
const left = (await readLists(a, b)).filter((w) => !senses.has(w.id));
console.error(`Còn ${left.length} mục`);
for (const w of left.slice(0, Number(n))) console.log([w.id, [...new Set(w.pos.map((p) => p[0]))].join(','), w.note, w.ipa ? '' : 'thiếu phiên âm'].join('|').replace(/\|+$/, ''));
