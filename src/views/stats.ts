import type { Render } from '../main';
import { grade, questionsOf, scaled } from '../core/exam';
import { byPart, perDay, retention, streak } from '../core/stats';
import { countdown, date, fill, h, percent } from '../ui';

const ENOUGH = 20;
const MODE = { full: 'Thi đủ', part: 'Luyện', redo: 'Làm lại câu sai' };

export const render: Render = (app, root) => {
  function draw(): void {
    const now = Date.now();
    const days = streak(app.revs, app.results, now);
    const mem = retention(app.fsrs, app.revs, now);
    const daily = perDay(app.revs, now);
    const parts = byPart(app.results, app.exams).filter((p) => p.total);
    const max = Math.max(1, ...daily.map((d) => d.n));
    const sum = daily.reduce((s, d) => s + d.n, 0);
    const known = Object.values(app.edits).filter((e) => e.known).length;
    const need = ENOUGH - mem.total;
    const tip = h('p', { class: 'tip', 'aria-hidden': 'true' }, 'Chạm vào một cột để xem số lượt.');
    const show = (d: { day: number; n: number }) => fill(tip, `${date(d.day)}: `, h('strong', null, `${d.n} lượt`));

    fill(root, h('h1', null, 'Thống kê'),
      h('dl', { class: 'tiles' },
        h('div', null, h('dt', null, 'Chuỗi ngày học'), h('dd', null, `${days} ngày`)),
        h('div', null, h('dt', null, 'Tỷ lệ nhớ 30 ngày'), h('dd', null, need > 0 ? 'Chưa đủ' : percent(mem.right, mem.total)), h('dd', { class: 'hint' }, need > 0 ? `Cần thêm ${need} lượt ôn thẻ đã thuộc` : `${mem.right} trên ${mem.total} lượt ôn, mục tiêu 90%`)),
        h('div', null, h('dt', null, 'Từ đang học'), h('dd', null, app.cards.size.toLocaleString('vi')), h('dd', { class: 'hint' }, `${known.toLocaleString('vi')} từ đánh dấu đã biết`))),
      h('section', null, h('h2', null, 'Lượt ôn mỗi ngày'),
        sum ? [
          h('div', { class: 'days', onmouseleave: () => fill(tip, `${sum} lượt trong 30 ngày.`) }, daily.map((d) => {
            const bar = h('i', null);
            bar.style.height = d.n ? `max(3px, ${(d.n / max) * 100}%)` : '0';
            return h('div', { class: 'day', onmouseenter: () => show(d), onclick: () => show(d) }, bar);
          })),
          h('div', { class: 'axis' }, h('span', null, date(daily[0].day)), h('span', null, `cao nhất ${max}`), h('span', null, 'hôm nay')), tip,
          h('details', null, h('summary', null, 'Xem dạng bảng'), h('table', null, h('thead', null, h('tr', null, h('th', null, 'Ngày'), h('th', { class: 'num' }, 'Lượt'))), h('tbody', null, daily.filter((d) => d.n).map((d) => h('tr', null, h('td', null, date(d.day)), h('td', { class: 'num' }, d.n)))))),
        ] : h('p', null, 'Chưa có lượt nào trong 30 ngày. Học một phiên để thấy biểu đồ.')),
      h('section', null, h('h2', null, 'Đúng theo Part'),
        parts.length ? h('table', { class: 'bars' }, h('tbody', null, parts.map((p) => {
          const bar = h('i', null);
          bar.style.width = `${(p.right / p.total) * 100}%`;
          return h('tr', null, h('th', { scope: 'row' }, `Part ${p.no}`, h('small', null, p.name)), h('td', { class: 'track' }, h('div', null, bar)), h('td', { class: 'num' }, percent(p.right, p.total), h('small', null, `${p.right}/${p.total}`)));
        }))) : h('p', null, 'Cần làm ít nhất một bài thi hoặc một Part.')),
      h('section', null, h('h2', null, 'Lịch sử bài thi'),
        app.results.length ? h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Ngày', 'Đề', 'Kiểu', 'Đúng', 'Thời gian', 'Điểm'].map((t) => h('th', null, t)))),
          h('tbody', null, [...app.results].reverse().map((r) => {
            const e = app.exams.get(r.exam);
            const s = e && r.mode === 'full' ? scaled(e, grade(e.key, r.ans, r.qs ?? questionsOf(e))) : null;
            return h('tr', null, h('td', null, date(r.t1)), h('td', null, h('a', { href: `#/phong-thi/ket-qua/${encodeURIComponent(r.id)}` }, e?.title ?? r.exam)), h('td', null, MODE[r.mode], r.part ? ` Part ${r.part}` : ''), h('td', { class: 'num' }, `${r.right}/${r.total}`), h('td', { class: 'num' }, countdown(r.t1 - r.t0)), h('td', { class: 'num' }, s?.total ?? '–'));
          })))) : h('p', null, 'Chưa có bài nào.')));
  }
  draw();
  return { refresh: draw };
};
