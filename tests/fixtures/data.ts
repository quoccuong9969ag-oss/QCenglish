import type { Choice, Exam } from '../../src/core/exam';
import type { Level, Word } from '../../src/core/words';

/** Từ tự đặt, không lấy từ danh sách nào. */
export function word(i: number, lv: Level = 'A1', extra: Partial<Word> = {}): Word {
  return {
    id: `tu${i}-1`, w: `tu${i}`, note: '', pos: [['n', lv]], lv, list: 3000, ipa: `/tu${i}/`,
    vi: [['n', `nghĩa số ${i}`]], src: 'ai', ex: `This is tu${i} here.`, exvi: `Đây là tu${i}.`, exsrc: 'ai', ...extra,
  };
}

const LETTERS: Choice[] = ['A', 'B', 'C'];
export function exam(id: string, qs: number[], extra: Partial<Exam> = {}): Exam {
  return {
    id, title: `Đề ${id}`, pdf: 'de.pdf', pages: [1, 2], mins: { L: 45, R: 75 },
    key: Object.fromEntries(qs.map((q) => [q, LETTERS[q % 3]])), audio: [], script: [], scale: null, ...extra,
  };
}
export const range = (a: number, b: number): number[] => Array.from({ length: b - a + 1 }, (_, i) => a + i);
