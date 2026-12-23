import type { Render } from '../main';
import { diffWords } from '../core/diff';
import type { Word } from '../core/words';
import { canSpeak, onVoices, speak, stopSpeaking } from '../speech';
import { button, fill, h, segmented } from '../ui';
import { noWords } from './parts';

type Kind = 'word' | 'sentence';
const RATES: [number, string][] = [[0.6, 'Rất chậm'], [0.8, 'Chậm'], [1, 'Thường'], [1.2, 'Nhanh']];
let kind: Kind = 'sentence';

export const render: Render = (app, root) => {
  let rate = app.settings.rate;
  let item: Word | null = null;
  const recent: string[] = [];

  /** Ưu tiên từ đang học; chưa đủ 10 từ thì lấy thêm từ đầu danh sách. */
  function pick(): Word | null {
    const usable = app.words.filter((w) => kind === 'word' || w.ex);
    const learning = usable.filter((w) => app.cards.has(w.id));
    const pool = learning.length >= 10 ? learning : [...learning, ...usable.filter((w) => !app.cards.has(w.id)).slice(0, 50)];
    const fresh = pool.filter((w) => !recent.includes(w.id));
    const from = fresh.length ? fresh : pool;
    const w = from[Math.floor(Math.random() * from.length)] ?? null;
    if (w) recent.push(w.id);
    if (recent.length > 20) recent.shift();
    return w;
  }
  const text = () => (kind === 'word' ? item!.w : item!.ex);
  const stage = h('div', { class: 'stage' });

  function next(play: boolean): void {
    item = pick();
    if (!item) return fill(stage, h('p', null, 'Chưa có câu ví dụ nào trong kho từ.'));
    const input = h('textarea', { rows: 2, lang: 'en', autocapitalize: 'none', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Chép lại những gì bạn nghe', placeholder: 'Chép lại những gì bạn nghe', onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); check(); } } });
    const out = h('div', { 'aria-live': 'polite' });
    const go = h('button', { type: 'button', class: 'btn primary', onclick: () => check() }, 'Kiểm tra');
    let done = false;
    function check(): void {
      if (done) return next(true);
      done = true;
      const ops = diffWords(text(), input.value);
      const ok = ops.filter((o) => o.op === 'ok').length;
      const all = ops.filter((o) => o.op !== 'extra').length;
      const w = item!;
      fill(out, h('p', { class: `verdict ${ops.every((o) => o.op === 'ok') ? 'good' : ''}` }, `Đúng ${ok} trên ${all} từ`),
        h('p', { class: 'diff', lang: 'en' }, ops.map((o) => [
          o.op === 'ok' ? h('span', { class: 'ok' }, o.word)
          : o.op === 'missing' ? h('span', { class: 'missing' }, o.word, h('small', null, 'thiếu'))
          : o.op === 'extra' ? h('span', { class: 'extra' }, h('s', null, o.word), h('small', null, 'thừa'))
          : h('span', { class: 'wrong' }, o.word, h('small', null, h('s', null, o.typed))), ' '])),
        h('p', { class: 'exvi' }, kind === 'word' ? w.vi.map((v) => v[1]).join('; ') : w.exvi));
      input.readOnly = true;
      fill(go, 'Tiếp');
      go.focus();
    }
    fill(stage, h('article', { class: 'card' }, h('div', { class: 'row center' }, button(kind === 'word' ? 'Nghe từ' : 'Nghe câu', () => { void speak(text(), rate); input.focus(); }, 'primary big', { 'data-listen': '' })), input, out), h('div', { class: 'actions' }, go));
    if (play) {
      void speak(text(), rate);
      input.focus({ preventScroll: true });
    }
  }

  function draw(): void {
    if (!app.words.length) return fill(root, noWords(app));
    if (!canSpeak()) return fill(root, h('section', { class: 'empty' }, h('h1', null, 'Máy này không có giọng tiếng Anh'), h('p', null, 'Nghe chép cần giọng đọc của hệ điều hành. Trên Windows: mở Cài đặt, Thời gian và ngôn ngữ, Giọng nói, rồi thêm giọng English (United States). Trên iPhone: mở Cài đặt, Trợ năng, Nội dung được đọc, Giọng nói. Sau đó tải lại trang.')));
    fill(root, h('h1', null, 'Nghe chép'),
      h('div', { class: 'row spread' },
        segmented<Kind>('Nội dung', [['sentence', 'Câu'], ['word', 'Từ']], kind, (k) => { kind = k; next(false); }),
        segmented('Tốc độ', RATES, rate, (r) => { rate = r; void app.setSetting('rate', r); })),
      stage, h('p', { class: 'hint center' }, 'Không tính hoa thường và dấu câu. Enter để kiểm tra, Enter lần nữa sang câu tiếp.'));
    next(false);
  }
  draw();
  const off = onVoices(draw);
  return { leave: () => { off(); stopSpeaking(); }, refresh: () => { if (!item) draw(); } };
};
