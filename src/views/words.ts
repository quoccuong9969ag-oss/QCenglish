import type { App } from '../app';
import type { Render } from '../main';
import { LEVELS, WordIndex, type Filter, type Level, type Status, type Word } from '../core/words';
import { onVoices } from '../speech';
import { button, date, field, fill, h } from '../ui';
import { editMeaning, listenButton, meanings, noWords, oxfordLink, sourceNote } from './parts';

const STATUS: Record<Status, string> = { new: 'Chưa học', learning: 'Đang học', known: 'Đã biết' };
const PAGE = 100;
const filter: Filter = { q: '', level: '', status: '' };

export const render: Render = (app, root, args) => {
  if (!app.words.length) {
    fill(root, noWords(app));
    return { refresh: () => void (location.hash = '#/hom-nay') };
  }
  return args[0] === 'sang' ? sieve(app, root) : list(app, root);
};

function list(app: App, root: HTMLElement) {
  let index: WordIndex;
  let shown = PAGE;
  let hits: Word[] = [];
  const build = () => { index = new WordIndex(app.words, app.edits, (id) => app.cards.has(id)); };
  const total = h('p', { class: 'hint', 'aria-live': 'polite' });
  const rows = h('div', { class: 'words' });
  const more = button('Hiện thêm 100 từ', () => { shown += PAGE; drawRows(shown - PAGE); });

  function row(w: Word): HTMLElement {
    const el = h('details', { class: 'wrow' });
    const vi = () => (app.edits[w.id]?.vi ?? w.vi).map((m) => m[1]).join('; ');
    const draw = () => {
      const st = index.status(w.id);
      const body = h('div', { class: 'wbody' });
      const card = app.cards.get(w.id);
      const inside = () => fill(body, meanings(app, w),
        w.ex ? h('blockquote', null, h('p', { lang: 'en' }, w.ex), w.exvi ? h('p', { class: 'exvi' }, w.exvi) : null) : null,
        h('p', { class: 'hint' }, sourceNote(app, w), card ? ` Ôn tiếp: ${date(card.due.getTime())}.` : ''),
        h('div', { class: 'row' }, listenButton(app, w.w), w.ex ? listenButton(app, w.ex, 'Nghe câu') : null,
          button('Sửa nghĩa', () => editMeaning(app, w, () => { build(); draw(); })),
          button(st === 'known' ? 'Bỏ đánh dấu đã biết' : 'Đánh dấu đã biết', async () => { await app.edit(w.id, { known: st !== 'known' }); draw(); el.querySelector('summary')!.focus(); }),
          oxfordLink(w)));
      fill(el, h('summary', null, h('span', { class: 'w', lang: 'en' }, w.w, w.note ? h('span', { class: 'note' }, ` (${w.note})`) : null), h('span', { class: 'ipa' }, w.ipa), h('span', { class: 'v' }, vi()), h('span', { class: `st ${st}` }, st === 'new' ? w.lv : `${w.lv}, ${STATUS[st].toLowerCase()}`)), body);
      if (el.open) inside();
      el.ontoggle = () => { if (el.open) inside(); };
    };
    draw();
    return el;
  }
  function drawRows(from = 0): void {
    if (!from) rows.replaceChildren();
    rows.append(...hits.slice(from, shown).map(row));
    more.hidden = shown >= hits.length;
  }
  function find(): void {
    hits = index.search(filter);
    shown = PAGE;
    fill(total, hits.length ? `${hits.length.toLocaleString('vi')} mục từ` : 'Không có từ nào khớp. Thử bỏ bớt điều kiện lọc.');
    drawRows();
  }
  const select = <T extends string>(all: string, opts: [T, string][], value: T | '', set: (v: T | '') => void) => {
    const s = h('select', { onchange: () => { set(s.value as T | ''); find(); } }, h('option', { value: '' }, all), opts.map(([v, t]) => h('option', { value: v }, t)));
    s.value = value;
    return s;
  };
  const q = h('input', { type: 'search', value: filter.q, placeholder: 'Từ tiếng Anh hoặc nghĩa', autocapitalize: 'none', oninput: () => { filter.q = q.value; find(); } });
  fill(root, h('div', { class: 'title' }, h('h1', null, 'Từ vựng'), h('a', { class: 'btn', href: '#/tu-vung/sang' }, 'Sàng từ đã biết')),
    h('div', { class: 'filters' }, field('Tìm', q),
      field('Cấp độ', select<Level>('Mọi cấp độ', LEVELS.map((l) => [l, l]), filter.level, (v) => (filter.level = v))),
      field('Trạng thái', select<Status>('Mọi trạng thái', Object.entries(STATUS) as [Status, string][], filter.status, (v) => (filter.status = v)))),
    total, rows, more);
  build();
  find();
  return { refresh: () => { build(); find(); } };
}

/** Đi nhanh qua từng từ để loại những từ đã biết khỏi lịch học. */
function sieve(app: App, root: HTMLElement) {
  const order = app.words.map((w, i) => ({ w, i })).sort((a, b) => a.w.list - b.w.list || LEVELS.indexOf(a.w.lv) - LEVELS.indexOf(b.w.lv) || a.i - b.i).map((x) => x.w);
  const todo = () => order.find((w) => app.edits[w.id]?.known === undefined && !app.cards.has(w.id));
  const past: string[] = [];
  let forced: Word | undefined;
  let busy = false;
  const stage = h('div', { class: 'stage' });
  const progress = h('p', { class: 'count' });
  const back = button('Từ trước', () => { const id = past.pop(); forced = app.words.find((w) => w.id === id); draw(); }, 'quiet');

  async function judge(known: boolean): Promise<void> {
    const w = forced ?? todo();
    if (!w || busy) return;
    busy = true;
    await app.edit(w.id, { known });
    busy = false;
    past.push(w.id);
    forced = undefined;
    draw();
  }
  function draw(): void {
    const w = forced ?? todo();
    const done = order.filter((x) => app.edits[x.id]?.known !== undefined || app.cards.has(x.id)).length;
    fill(progress, h('strong', null, done.toLocaleString('vi')), ` trên ${order.length.toLocaleString('vi')} từ đã xem`);
    back.disabled = !past.length;
    if (!w) return fill(stage, h('section', { class: 'empty' }, h('h1', null, 'Đã sàng xong mọi từ'), h('a', { class: 'btn primary', href: '#/hom-nay' }, 'Vào học')));
    fill(stage,
      h('article', { class: 'card' }, h('p', { class: 'word', lang: 'en' }, h('mark', null, w.w), w.note ? h('span', { class: 'note' }, ` (${w.note})`) : null), h('p', { class: 'ipa' }, w.ipa, ' ', h('span', { class: 'level' }, w.lv)),
        h('div', { class: 'row center' }, listenButton(app, w.w)), h('details', { class: 'peek' }, h('summary', null, 'Xem nghĩa'), meanings(app, w))),
      h('div', { class: 'actions two' }, button('Đã biết', () => void judge(true)), button('Chưa biết', () => void judge(false), 'primary')));
  }
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') void judge(true);
    else if (e.key === 'ArrowRight') void judge(false);
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', keys);
  fill(root, h('div', { class: 'title' }, h('h1', null, 'Sàng từ đã biết'), h('a', { class: 'btn', href: '#/tu-vung' }, 'Về danh sách')),
    h('p', { class: 'hint' }, 'Từ đã biết không vào lịch học. Phím mũi tên trái: đã biết. Mũi tên phải: chưa biết.'),
    h('div', { class: 'today-head' }, progress, back), stage);
  draw();
  const off = onVoices(draw);
  return { leave: () => { document.removeEventListener('keydown', keys); off(); void app.syncNow(); } };
}
