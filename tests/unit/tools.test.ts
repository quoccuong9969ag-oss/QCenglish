import { describe, expect, it } from 'vitest';
import { problems } from '../../tools/check-leak';
import { joinLines, parseEntry } from '../../tools/parse-oxford';
import { parseScript } from '../../tools/import-ets-sample';
import { toIpa } from '../../tools/ipa';
import { range } from '../fixtures/data';

const word = (i: number) => String.fromCharCode(97 + (i % 26), 97 + (Math.floor(i / 26) % 26), 98);
const check = (path: string, text: string) => problems(path, Buffer.from(text));

describe('đọc danh sách từ', () => {
  it('nối dòng cho tới khi gặp cấp độ', () => {
    expect(joinLines(['The Oxford 3000™ (American English)', 'foo (bar', 'baz) n.,', 'v. A1', '', '© Oxford University Press', '2 / 11', 'qux adj. B2'])).toEqual(['foo (bar baz) n., v. A1', 'qux adj. B2']);
    expect(() => joinLines(['foo n.'])).toThrow();
  });
  it('cấp độ áp dụng cho mọi loại từ đứng trước nó', () => {
    expect(parseEntry('foo adj., det., pron., v. A2, adv. B1')).toMatchObject({ w: 'foo', lv: 'A2', pos: [['adj', 'A2'], ['det', 'A2'], ['pron', 'A2'], ['v', 'A2'], ['adv', 'B1']] });
    expect(parseEntry('foo2 (a/b c) det./number A1, adv. A2')).toMatchObject({ w: 'foo', no: 2, note: 'a/b c', pos: [['det', 'A1'], ['number', 'A1'], ['adv', 'A2']] });
    expect(parseEntry('foo adv. A1, prep., noun., adj. A2').pos).toHaveLength(4);
    expect(parseEntry('foo to modal v. A2')).toMatchObject({ w: 'foo to', pos: [['modal v', 'A2']] });
    expect(parseEntry('f, fo indefinite article A1').w).toBe('f, fo');
    expect(() => parseEntry('foo xyz. A1')).toThrow();
    expect(() => parseEntry('foo n. A1, v.')).toThrow();
  });
});

describe('chặn lộ dữ liệu', () => {
  it('chặn PDF, MP3, mã truy cập và file dữ liệu', () => {
    expect(check('a.pdf', 'x')).not.toEqual([]);
    expect(check('a.txt', '%PDF-1.7')).not.toEqual([]);
    expect(check('src/a.ts', `const t = "ghp_${'a1B2'.repeat(9)}"`)).not.toEqual([]);
    expect(check('src/a.ts', `github_pat_${'11ABC_x'.repeat(9)}`)).not.toEqual([]);
    expect(check('words/oxford.json', '[]')).not.toEqual([]);
    expect(check('tmp/may.jsonl', '')).not.toEqual([]);
    expect(problems('x.bin', Buffer.from([1, 0, 2]))).not.toEqual([]);
  });
  it('chặn danh sách trên 50 từ ở mọi kiểu viết', () => {
    const w = range(0, 59).map(word);
    for (const t of [w.join('\n'), w.join(', '), JSON.stringify(w), JSON.stringify(w, null, 2), w.map((x) => `- ${x}`).join('\n'), w.map((x) => `{"w":"${x}"}`).join(','), w.map((x) => `${x} n. B1`).join('\n')]) expect(check('a.txt', t), t.slice(0, 40)).not.toEqual([]);
    expect(check('a.txt', w.slice(0, 40).join('\n'))).toEqual([]);
  });
});

describe('phiên âm và lời thoại', () => {
  it('ARPABET sang IPA', () => {
    expect(toIpa('B UH1 K')).toBe('bʊk');
    expect(toIpa('B AH0 N AE1 N AH0')).toBe('bəˈnænə');
    expect(toIpa('ER0 AW1 N D')).toBe('əˈraʊnd');
    expect(toIpa('AH0 B IH1 L AH0 T IY2')).toBe('əˈbɪləti');
    expect(toIpa('IH2 N K R IY1 S')).toBe('ɪnˈkris');
    expect(toIpa('EH1 K S T R AH0')).toBe('ˈɛkstrə');
  });
  it('tách lời thoại theo câu và người nói', () => {
    const got = parseScript(['(N) Now Part 1 will begin.', '1. (N) Look here.', '(W-Am) (A) One.', '(B) Two. [5 seconds]', '(N) PART 3', 'Directions: x', '(N) Questions 32 through 33 refer to the talk.', '(M-Au) Hi', 'there.', '32. (N) Who? [8 seconds]', '- 4 -', '33. (N) Why? [8 seconds]', '(N) Go on to the next page. [5 seconds]']);
    expect(got).toEqual([
      { q: [1], lines: [['N', 'Look here.'], ['W', '(A) One.'], ['W', '(B) Two.'], ['P', '5']] },
      { q: [32, 33], lines: [['N', 'Questions 32 through 33 refer to the talk.'], ['M', 'Hi there.'], ['N', 'Number 32. Who?'], ['P', '8'], ['N', 'Number 33. Why?'], ['P', '8']] },
    ]);
  });
});
