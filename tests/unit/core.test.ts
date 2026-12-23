import { describe, expect, it } from 'vitest';
import { diffWords } from '../../src/core/diff';
import { canAnswer, clock, finish, grade, parseKey, parseScale, scaled, type Attempt, type Choice } from '../../src/core/exam';
import { replay, review, scheduler, Session, State } from '../../src/core/fsrs';
import { activeReviews, appendLines, dayStart, parseLog, type Grade, type LogEvent, type RevEvent } from '../../src/core/log';
import { mergeMaps } from '../../src/core/merge';
import { afterResult, dueMistakes, type Mistakes } from '../../src/core/mistakes';
import { byPart, perDay, retention, streak } from '../../src/core/stats';
import { sameAnswer, WordIndex, type Edits } from '../../src/core/words';
import { exam, range, word } from '../fixtures/data';

const MIN = 60_000;
const DAY = 86_400_000;
const T = new Date(2026, 11, 23, 9).getTime();
const rev = (id: string, t: number, w: string, g: Grade): RevEvent => ({ id, t, k: 'rev', w, g, dir: 'en', ms: 1000 });

describe('nhật ký', () => {
  it('bỏ lượt hoàn tác và lượt trùng', () => {
    const e: LogEvent[] = [rev('b', 2, 'x', 3), rev('a', 1, 'x', 1), rev('a', 1, 'x', 1), { id: 'u', t: 3, k: 'undo', of: 'b' }];
    expect(activeReviews(e).map((r) => r.id)).toEqual(['a']);
  });
  it('chỉ ghi thêm, giữ nguyên dòng cũ kể cả dòng hỏng', () => {
    const old = 'dòng hỏng\n{"id":"a","t":1,"k":"rev","w":"x","g":3,"dir":"en","ms":5}';
    const next = appendLines(old, [rev('a', 1, 'x', 3), rev('b', 2, 'x', 3)]);
    expect(next.startsWith(old)).toBe(true);
    expect(parseLog(next).map((e) => e.id)).toEqual(['a', 'b']);
    expect(appendLines(next, parseLog(next))).toBe(next);
  });
});

describe('lịch ôn', () => {
  it('thẻ mới chấm Nhớ: độ bền 2,3065, độ khó 2,1181, hẹn 10 phút', () => {
    const c = review(scheduler(false), undefined, T, 3);
    expect(c.stability).toBeCloseTo(2.3065, 4);
    expect(c.difficulty).toBeCloseTo(2.1181, 4);
    expect(c.due.getTime() - T).toBe(10 * MIN);
  });
  it('chạy lại nhật ký, dù có dao động và xáo thứ tự, vẫn cho cùng trạng thái', () => {
    const f = scheduler(true);
    const ev: LogEvent[] = [];
    let t = T;
    for (let i = 0; i < 300; i++) ev.push(rev(`e${i}`, (t += 7 * 3600_000 + i), `w${i % 9}`, ((i * 7) % 4 + 1) as Grade));
    ev.push({ id: 'u', t: t + 1, k: 'undo', of: 'e299' });
    const a = [...replay(f, ev)].sort();
    expect([...replay(scheduler(true), [...ev].reverse())].sort()).toEqual(a);
    expect([...replay(f, ev.slice(0, 299))].sort()).toEqual(a);
  });
  it('không hẹn quá 365 ngày', () => {
    const f = scheduler(true);
    let c = review(f, undefined, T, 4);
    for (let i = 0; i < 20; i++) {
      const t = c.due.getTime();
      c = review(f, c, t, 4);
      expect(c.due.getTime() - t).toBeLessThanOrEqual(365 * DAY);
    }
  });
});

describe('phiên học', () => {
  function setup(newPerDay = 3, edits: Edits = {}) {
    const words = [word(1, 'B1'), word(2), word(3), word(4), word(5)];
    const f = scheduler(false);
    const events: LogEvent[] = [];
    const cards = new Map(replay(f, events));
    const s = new Session(words, edits, cards, () => activeReviews(events), newPerDay);
    const answer = (now: number, g: Grade = 3) => {
      const st = s.next(now)!;
      if (st.kind === 'ask') {
        events.push(rev(`e${events.length}`, now, st.word.id, g));
        cards.set(st.word.id, review(f, cards.get(st.word.id), now, g));
      }
      s.done(st);
      return `${st.kind}:${st.word.w}:${st.dir}`;
    };
    return { s, answer, cards, events };
  }
  it('xem trước, hỏi lại sau ít nhất 2 thẻ khác, theo cấp độ', () => {
    const { s, answer } = setup();
    expect(s.left(T)).toBe(3);
    const log = range(1, 6).map(() => answer(T));
    expect(log).toEqual(['preview:tu2:en', 'preview:tu3:en', 'preview:tu4:en', 'ask:tu2:en', 'ask:tu3:en', 'ask:tu4:en']);
    expect(s.next(T)).toBeNull();
    expect(s.nextDue()).toBe(T + 10 * MIN);
    expect(answer(T + 10 * MIN)).toBe('ask:tu2:vi');
  });
  it('thẻ đang học đứng trước, từ đã biết không vào lịch, sang ngày mới có từ mới', () => {
    const { s, answer, cards } = setup(2, { 'tu2-1': { known: true, at: 1 } });
    range(1, 4).forEach(() => answer(T));
    expect([...cards.keys()]).toEqual(['tu3-1', 'tu4-1']);
    expect(s.next(T + MIN)).toBeNull();
    const tomorrow = dayStart(T, 1) + 1;
    expect(answer(tomorrow)).toBe('ask:tu3:vi');
    expect(answer(tomorrow)).toBe('ask:tu4:vi');
    expect(answer(tomorrow)).toBe('preview:tu5:en');
    expect(answer(tomorrow)).toBe('preview:tu1:en');
  });
  it('thẻ ôn đến hạn lúc nào trong ngày cũng được ôn từ 0 giờ', () => {
    const { s, answer, cards } = setup(1);
    answer(T), answer(T), answer(T + 10 * MIN);
    const c = cards.get('tu2-1')!;
    expect(c.state).toBe(State.Review);
    expect(s.next(dayStart(c.due.getTime()) + 1)?.word.id).toBe('tu2-1');
  });
});

describe('phòng thi', () => {
  it('đọc ba kiểu đáp án', () => {
    const letters = range(1, 200).map((q) => 'ABC'[q % 3]).join('');
    expect(Object.keys(parseKey(letters).key)).toHaveLength(200);
    expect(parseKey('1A 2C').key).toEqual({ 1: 'A', 2: 'C' });
    expect(parseKey('1. A\n2) c\n3 - (D)').key).toEqual({ 1: 'A', 2: 'C', 3: 'D' });
  });
  it('báo câu thiếu, câu trùng và chữ lạ', () => {
    const r = parseKey('1A 2B 2C 5D xyz 201A 8D');
    expect(r.missing).toEqual([3, 4, 6, 7]);
    expect(r.dup).toEqual([2]);
    expect(r.bad).toEqual(['201A', 'xyz', '8D']);
    expect(r.key[2]).toBe('B');
    expect(parseKey('').key).toEqual({});
  });
  const e = exam('x', range(1, 200), { scale: { L: parseScale('100 495\n96-99 480-490')!, R: parseScale('100  495')! } });
  const att = (over: Partial<Attempt> = {}): Attempt => ({ id: 'r', exam: 'x', mode: 'full', qs: range(1, 200), t0: T, tR: null, ans: {}, flag: [], audio: { i: 0, at: 0 }, ...over });
  it('đúng hết và sai hết', () => {
    const wrong = Object.fromEntries(range(1, 200).map((q) => [q, e.key[q] === 'A' ? 'B' : 'A'])) as Record<string, Choice>;
    expect(grade(e.key, e.key, range(1, 200))).toMatchObject({ right: 200, total: 200, L: 100, R: 100 });
    expect(grade(e.key, wrong, range(1, 200)).right).toBe(0);
    expect(grade(e.key, {}, range(1, 200)).right).toBe(0);
  });
  it('chỉ quy đổi điểm khi có bảng', () => {
    const s = grade(e.key, e.key, range(1, 200));
    expect(scaled(e, s)).toEqual({ L: '495', R: '495', total: '990' });
    expect(scaled(e, { ...s, L: 97 })?.total).toBe('975–985');
    expect(scaled({ ...e, scale: null }, s)).toBeNull();
    expect(scaled(e, { ...s, L: 3 })).toBeNull();
  });
  it('đồng hồ 45 + 75 phút tính theo giờ thật', () => {
    expect(clock(att(), e, T)).toMatchObject({ phase: 'L', left: 45 * MIN });
    expect(clock(att(), e, T + 45 * MIN)).toMatchObject({ phase: 'R', left: 75 * MIN });
    expect(clock(att({ tR: T + 30 * MIN }), e, T + 31 * MIN)).toMatchObject({ phase: 'R', left: 74 * MIN });
    expect(clock(att(), e, T + 120 * MIN).phase).toBe('over');
    expect(finish(att(), e, T + DAY).t1).toBe(T + 120 * MIN);
    expect(canAnswer(att(), e, 101, T)).toBe(false);
    expect(canAnswer(att(), e, 1, T + 46 * MIN)).toBe(false);
    expect(canAnswer(att({ mode: 'part' }), e, 101, T + DAY)).toBe(true);
  });
});

describe('sổ lỗi', () => {
  it('quay lại sau 3, 7, 21 ngày; đúng ba lần thì ra; sai thì về 3 ngày', () => {
    const e = exam('x', [101]);
    let book: Mistakes = {};
    const good = e.key[101];
    const bad: Choice = good === 'A' ? 'B' : 'A';
    const act = (now: number, c: Choice) =>
      (book = { ...book, ...afterResult(book, e, { id: 'r', exam: 'x', mode: 'redo', t0: now, t1: now, ans: { 101: c }, flag: [], qs: [101], right: 0, total: 1 }, now) });
    const at = (d: number) => dayStart(T, d) + 1000;
    const m = () => book['x:101'];
    act(at(0), good);
    expect(book).toEqual({});
    act(at(0), bad);
    expect(m().due).toBe(dayStart(T, 3));
    act(at(1), good);
    expect(m().ok).toBe(0);
    expect(dueMistakes(book, at(2))).toEqual([]);
    expect(dueMistakes(book, at(3))).toHaveLength(1);
    act(at(3), good);
    expect(m().due).toBe(dayStart(T, 10));
    act(at(10), bad);
    expect(m()).toMatchObject({ ok: 0, bad: 2, due: dayStart(T, 13) });
    act(at(13), good);
    expect(m().due).toBe(dayStart(T, 20));
    act(at(20), good);
    expect(m().due).toBe(dayStart(T, 41));
    act(at(41), good);
    expect(m().out).toBe(true);
    expect(dueMistakes(book, at(400))).toEqual([]);
  });
});

describe('gộp', () => {
  it('giữ mục mới hơn và không phụ thuộc thứ tự', () => {
    const a = { x: { v: 1, at: 1 }, y: { v: 2, at: 9 }, z: { v: 5, at: 3 } };
    const b = { x: { v: 3, at: 2 }, y: { v: 4, at: 1 }, z: { v: 6, at: 3 }, k: { v: 0, at: 0 } };
    expect(mergeMaps<Record<string, { v: number; at: number }>>(a, b)).toEqual({ x: b.x, y: a.y, z: b.z, k: b.k });
    expect(mergeMaps<Record<string, { v: number; at: number }>>(b, a)).toEqual(mergeMaps<Record<string, { v: number; at: number }>>(a, b));
  });
});

describe('so bài chép', () => {
  const ops = (a: string, b: string) => diffWords(a, b).map((o) => (o.op === 'wrong' ? `${o.word}≠${o.typed}` : o.op === 'ok' ? o.word : `${o.op === 'missing' ? '-' : '+'}${o.word}`)).join(' ');
  it('đúng, thiếu, thừa và sai từ', () => {
    expect(ops('I booked a room.', 'i booked a room')).toBe('I booked a room');
    expect(ops('I booked a room.', 'I booked room')).toBe('I booked -a room');
    expect(ops('I booked a room.', 'I have booked a room')).toBe('I +have booked a room');
    expect(ops('I booked a room.', 'I looked a room')).toBe('I booked≠looked a room');
    expect(ops("It’s “here”, isn't it?", "it's here isn't it")).toBe("It's here isn't it");
    expect(ops('I booked a room.', 'i looked room now')).toBe('I booked≠looked -a room +now');
    expect(ops('Go now', '')).toBe('-Go -now');
    expect(ops('Go', 'Go now please')).toBe('Go +now +please');
  });
});

describe('thống kê khớp phép tính tay', () => {
  const day = (d: number, h = 9) => dayStart(T, d) + h * 3600_000;
  // Thẻ a: ngày -10 chấm Dễ (vào giai đoạn ôn), rồi ôn đúng, sai, đúng (đang học lại nên không tính).
  const revs = [rev('1', day(-40), 'z', 4), rev('2', day(-10), 'a', 4), rev('3', day(-2), 'a', 3), rev('4', day(-1), 'a', 1), rev('5', day(-1, 10), 'a', 3), rev('6', day(0), 'z', 3)];
  it('tỷ lệ nhớ 30 ngày: 2 đúng trên 3', () => expect(retention(scheduler(false), revs, T)).toEqual({ right: 2, total: 3 }));
  it('chuỗi ngày', () => {
    expect(streak(revs, [], T)).toBe(3);
    expect(streak(revs.slice(0, 5), [], T)).toBe(2);
    expect(streak(revs.slice(0, 3), [], T)).toBe(0);
  });
  it('lượt mỗi ngày', () => {
    const d = perDay(revs, T);
    expect(d).toHaveLength(30);
    expect(d.at(-1)!.n).toBe(1);
    expect(d.at(-2)!.n).toBe(2);
    expect(d.reduce((s, x) => s + x.n, 0)).toBe(5);
  });
  it('đúng theo Part, không tính lượt làm lại', () => {
    const e = exam('x', [1, 2, 7, 101, 102]);
    const base = { exam: 'x', t0: T, t1: T, flag: [], right: 0, total: 0 };
    const rows = byPart(
      [
        { ...base, id: '1', mode: 'full', ans: { 1: e.key[1], 7: e.key[7], 101: e.key[101] } },
        { ...base, id: '2', mode: 'part', part: 5, qs: [101, 102], ans: { 102: e.key[102] } },
        { ...base, id: '3', mode: 'redo', qs: [2], ans: { 2: e.key[2] } },
      ],
      new Map([['x', e]]),
    );
    expect(rows.filter((r) => r.total).map((r) => [r.no, r.right, r.total])).toEqual([[1, 1, 2], [2, 1, 1], [5, 2, 4]]);
  });
});

describe('kho từ', () => {
  it('tìm 5000 từ dưới 100 ms, bỏ dấu được, từ khớp đầu đứng trước', () => {
    const words = range(1, 5000).map((i) => word(i));
    words.push(word(9001, 'B2', { id: 'sua-1', w: 'mend', vi: [['v', 'sửa chữa'], ['v', 'đắp']] }));
    const ix = new WordIndex(words, { 'tu3-1': { known: true, at: 1 }, 'tu4-1': { vi: [['n', 'cái mới']], at: 1 } }, (id) => id === 'tu5-1');
    const t = performance.now();
    expect(ix.search({ q: 'sua chua', level: '', status: '' }).map((w) => w.w)).toEqual(['mend']);
    expect(performance.now() - t).toBeLessThan(100);
    expect(ix.search({ q: 'dap', level: 'B2', status: '' })).toHaveLength(1);
    expect(ix.search({ q: 'tu3', level: '', status: '' })[0].w).toBe('tu3');
    expect(ix.search({ q: '', level: '', status: 'known' }).map((w) => w.w)).toEqual(['tu3']);
    expect(ix.search({ q: 'cai moi', level: '', status: 'new' }).map((w) => w.w)).toEqual(['tu4']);
    expect(ix.search({ q: '', level: '', status: 'learning' }).map((w) => w.w)).toEqual(['tu5']);
  });
  it('chấm từ gõ vào', () => {
    expect(sameAnswer(' Ice  Cream ', 'ice cream')).toBe(true);
    expect(sameAnswer('an', 'a, an')).toBe(true);
    expect(sameAnswer('t-shirt', 'T-shirt')).toBe(true);
    expect(sameAnswer('o’clock', "o'clock")).toBe(true);
    expect(sameAnswer('', 'x')).toBe(false);
    expect(sameAnswer('bok', 'book')).toBe(false);
  });
});
