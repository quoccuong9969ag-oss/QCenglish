import type { Render } from '../main';
import { dueTimes, type Step } from '../core/fsrs';
import type { Grade } from '../core/log';
import { dueMistakes } from '../core/mistakes';
import { sameAnswer } from '../core/words';
import { onVoices, speak, stopSpeaking } from '../speech';
import { button, date, fill, h, interval, time, toast } from '../ui';
import { editMeaning, listenButton, meanings, noWords, oxfordLink, posName, sourceNote } from './parts';

const GRADES: [Grade, string][] = [[1, 'Quên'], [2, 'Khó'], [3, 'Nhớ'], [4, 'Dễ']];
const hide = (sentence: string, w: string) => {
  const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const out = sentence.replace(new RegExp(`(?<![\\p{L}])${esc}[\\p{L}]*`, 'giu'), '_____');
  return out === sentence ? '' : out;
};

export const render: Render = (app, root) => {
  let step: Step | null = null;
  let open = false;
  let typed: string | null = null;
  let since = 0;
  let busy = false;
  let timer = 0;

  const count = h('p', { class: 'count', 'aria-live': 'polite' });
  const undoBtn = button('Hoàn tác', () => void undo(), 'quiet', { 'aria-keyshortcuts': 'U' });
  const head = h('div', { class: 'today-head' }, count, undoBtn);
  const stage = h('div', { class: 'stage' });
  const side = h('div', { class: 'today-side' });

  function advance(): void {
    clearTimeout(timer);
    const had = step;
    step = app.session.next(Date.now());
    open = false;
    typed = null;
    since = performance.now();
    draw();
    // Xong phiên thì gửi ngay.
    if (had && !step) void app.syncNow();
  }

  async function rate(g: Grade): Promise<void> {
    if (!step || busy || !open) return;
    busy = true;
    try {
      stopSpeaking();
      await app.grade(step.word, g, step.dir, Math.round(performance.now() - since));
      app.session.done(step);
      advance();
    } catch {
      toast('Chưa ghi được lượt này. Kiểm tra dung lượng trống của máy rồi chấm lại.');
    } finally {
      busy = false;
    }
  }

  async function undo(): Promise<void> {
    if (busy) return;
    if (!(await app.undo())) return toast('Hôm nay chưa có lượt nào để hoàn tác.');
    advance();
  }

  async function markKnown(): Promise<void> {
    if (!step) return;
    const { word } = step;
    await app.edit(word.id, { known: true });
    app.session.done(step);
    toast(`Đã đánh dấu biết “${word.w}”. Đổi lại trong Từ vựng.`);
    advance();
  }

  function drawSide(): void {
    const n = dueMistakes(app.mistakes, Date.now()).filter((m) => app.exams.has(m.exam)).length;
    fill(side, n ? h('a', { class: 'callout', href: '#/phong-thi/lam-lai' }, h('strong', null, `${n} câu sai đến hạn`), h('span', null, 'Làm lại trong Phòng thi')) : null);
  }

  function draw(): void {
    drawSide();
    head.hidden = !app.words.length;
    if (!app.words.length) return fill(stage, noWords(app));
    const left = app.session.left(Date.now());
    fill(count, h('strong', null, left), ' thẻ còn lại');
    undoBtn.disabled = !app.lastToday();
    if (!step) return drawDone();
    const { word: w, kind, dir } = step;
    const note = w.note ? h('span', { class: 'note' }, ` (${w.note})`) : null;
    const kinds = [...new Set(w.pos.map((p) => posName(p[0])))].join(', ');
    const front = h('div', { class: 'face' }, h('p', { class: 'word', lang: 'en' }, h('mark', null, w.w), note), h('p', { class: 'ipa' }, w.ipa, ' ', h('span', { class: 'level' }, w.lv)), h('div', { class: 'row center' }, listenButton(app, w.w)));
    const back = () => [
      meanings(app, w),
      w.ex ? h('blockquote', null, h('p', { lang: 'en' }, w.ex), w.exvi ? h('p', { class: 'exvi' }, w.exvi) : null) : null,
      h('div', { class: 'row center tools' },
        w.ex ? listenButton(app, w.ex, 'Nghe câu') : null,
        button('Sửa nghĩa', () => editMeaning(app, w, draw), 'quiet'),
        oxfordLink(w)),
      h('p', { class: 'hint center' }, sourceNote(app, w)),
    ];

    if (kind === 'preview') {
      const next = button('Đã xem, thẻ tiếp', () => { app.session.done(step!); advance(); }, 'primary', { 'data-main': '' });
      fill(stage, h('article', { class: 'card' }, h('p', { class: 'tag' }, 'Từ mới'), front, back()), h('div', { class: 'actions two' }, button('Tôi đã biết từ này', () => void markKnown()), next));
      return next.focus({ preventScroll: true });
    }

    if (dir === 'en' && !open) {
      const flip = button('Lật thẻ', () => { open = true; draw(); }, 'primary', { 'data-main': '' });
      fill(stage, h('article', { class: 'card' }, h('p', { class: 'tag' }, 'Nhớ nghĩa'), front), h('div', { class: 'actions' }, flip));
      return flip.focus({ preventScroll: true });
    }

    if (dir === 'vi' && !open) {
      const input = h('input', { type: 'text', lang: 'en', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', 'aria-label': 'Gõ từ tiếng Anh', placeholder: 'Gõ từ tiếng Anh' });
      const blank = hide(w.ex, w.w);
      const check = (e?: Event) => {
        e?.preventDefault();
        typed = input.value;
        open = true;
        draw();
      };
      fill(stage, h('form', { onsubmit: check },
        h('article', { class: 'card' }, h('p', { class: 'tag' }, 'Gõ từ'), meanings(app, w), h('p', { class: 'hint center' }, `${kinds}${w.note ? ` (${w.note})` : ''}, ${w.lv}`),
          blank ? h('blockquote', null, h('p', { lang: 'en' }, blank), h('p', { class: 'exvi' }, w.exvi)) : null, input),
        h('div', { class: 'actions' }, h('button', { class: 'btn primary', type: 'submit' }, 'Kiểm tra'))));
      return input.focus({ preventScroll: true });
    }

    const right = typed === null ? null : sameAnswer(typed, w.w);
    const suggest: Grade = right === false ? 1 : 3;
    const due = dueTimes(app.fsrs, app.cards.get(w.id), Date.now());
    const verdict = right === null ? null
      : right ? h('p', { class: 'verdict good' }, 'Đúng rồi')
      : h('p', { class: 'verdict bad' }, typed!.trim() ? ['Bạn gõ: ', h('s', { lang: 'en' }, typed)] : 'Bạn chưa gõ từ nào');
    const buttons = GRADES.map(([g, label]) =>
      button([h('span', null, label), h('small', null, interval(due[g] - Date.now()))], () => void rate(g), `grade g${g}${g === suggest ? ' suggest' : ''}`, { 'aria-keyshortcuts': String(g), 'data-grade': g }));
    fill(stage, h('article', { class: 'card' }, h('p', { class: 'tag' }, dir === 'en' ? 'Nhớ nghĩa' : 'Gõ từ'), verdict, front, back()), h('div', { class: 'actions four', role: 'group', 'aria-label': 'Tự chấm' }, buttons));
    buttons[suggest - 1].focus({ preventScroll: true });
  }

  function drawDone(): void {
    const next = app.session.nextDue();
    const now = Date.now();
    const soon = next !== null && next - now < 12 * 3600_000 && new Date(next).toDateString() === new Date(now).toDateString();
    fill(stage, h('section', { class: 'empty' },
      h('h1', null, 'Xong thẻ của lúc này'),
      next === null ? h('p', null, 'Chưa có thẻ nào trong lịch. Tăng số từ mới mỗi ngày trong Cài đặt nếu bạn muốn học thêm.')
        : h('p', null, 'Thẻ tiếp theo: ', h('strong', null, soon ? `${time(next)} hôm nay` : date(next)), soon ? '. Cứ để trang mở, thẻ sẽ tự hiện.' : '.'),
      h('a', { class: 'btn', href: '#/nghe-chep' }, 'Luyện nghe chép')));
    if (soon) timer = window.setTimeout(advance, Math.max(500, next - now + 200));
  }

  function keys(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const typing = e.target instanceof HTMLInputElement;
    if (typing) return;
    if (open && '1234'.includes(e.key) && e.key) {
      e.preventDefault();
      void rate(Number(e.key) as Grade);
    } else if (e.key.toLowerCase() === 'u') void undo();
    else if (e.key.toLowerCase() === 'n' && step && (open || step.dir === 'en')) void speak(step.word.w, app.settings.rate);
    else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) {
      e.preventDefault();
      stage.querySelector<HTMLButtonElement>('[data-main], .suggest')?.click();
    }
  }

  fill(root, h('h1', { class: 'sr' }, 'Hôm nay'), side, head, stage, h('p', { class: 'hint center keys' }, 'Phím tắt: Space lật thẻ, 1 đến 4 để chấm, U hoàn tác, N nghe từ.'));
  document.addEventListener('keydown', keys);
  const off = onVoices(() => { if (step && !(step.dir === 'vi' && !open)) draw(); });
  advance();
  return {
    leave: () => { document.removeEventListener('keydown', keys); clearTimeout(timer); off(); },
    // Đang học dở một thẻ thì giữ nguyên thẻ đó.
    refresh: () => { if (!step) advance(); else drawSide(); },
  };
};
