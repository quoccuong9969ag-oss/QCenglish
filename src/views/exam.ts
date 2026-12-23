import type { App } from '../app';
import {
  canAnswer, choicesFor, clock, finish, grade, isListening, partOf, PARTS, questionsOf, scaled,
  type Attempt, type Choice, type Exam, type Mode, type PartNo, type ScriptBlock,
} from '../core/exam';
import { newId } from '../core/log';
import { afterResult, dueMistakes, REASONS } from '../core/mistakes';
import type { Render, View } from '../main';
import type { PdfView } from '../pdf';
import { canSpeak, onVoices, speak, stopSpeaking } from '../speech';
import { loadBinary } from '../store/sync';
import { button, countdown, date, fill, h, percent, segmented, toast } from '../ui';

const file = (e: Exam, name: string) => `exams/${e.id}/${name}`;

export const render: Render = async (app, root, args) => {
  if (args[0] === 'nap') return (await import('./exam-import')).render(app, root, args);
  if (args[0] === 'ket-qua') return review(app, root, args[1]);
  if (args[0] === 'lam-lai' && !app.attempt) {
    const due = dueMistakes(app.mistakes, Date.now()).filter((m) => app.exams.has(m.exam));
    const exam = due[0] && app.exams.get(due[0].exam);
    if (exam) await app.saveAttempt(begin(exam, 'redo', due.filter((m) => m.exam === exam.id).map((m) => m.q).sort((a, b) => a - b)));
  }
  if ((args[0] === 'lam' || args[0] === 'lam-lai') && app.attempt) {
    const exam = app.exams.get(app.attempt.exam);
    if (exam) return room(app, root, exam, app.attempt);
  }
  return lobby(app, root);
};

function begin(e: Exam, mode: Mode, qs: number[], part?: PartNo): Attempt {
  return { id: newId(), exam: e.id, mode, ...(part ? { part } : {}), qs, t0: Date.now(), tR: null, ans: {}, flag: [], audio: { i: 0, at: 0 } };
}

function lobby(app: App, root: HTMLElement): View {
  const start = async (e: Exam, mode: Mode, qs: number[], part?: PartNo) => {
    if (app.attempt && !confirmDrop) {
      confirmDrop = true;
      return toast('Bạn đang có bài làm dở. Bấm lần nữa để bỏ bài đó và bắt đầu bài mới.');
    }
    toast('');
    await app.saveAttempt(begin(e, mode, qs, part));
    location.hash = '#/phong-thi/lam';
  };
  let confirmDrop = false;
  function draw(): void {
    const exams = [...app.exams.values()].sort((a, b) => a.title.localeCompare(b.title, 'vi'));
    const a = app.attempt && app.exams.has(app.attempt.exam) ? app.attempt : null;
    const due = dueMistakes(app.mistakes, Date.now()).filter((m) => app.exams.has(m.exam)).length;
    fill(root, h('div', { class: 'title' }, h('h1', null, 'Phòng thi'), exams.length ? h('a', { class: 'btn', href: '#/phong-thi/nap' }, 'Nạp đề') : null),
      a ? h('a', { class: 'callout', href: '#/phong-thi/lam' }, h('strong', null, `Đang làm dở: ${app.exams.get(a.exam)!.title}`), h('span', null, `${Object.keys(a.ans).length}/${a.qs.length} câu. ${a.mode === 'full' ? 'Đồng hồ vẫn chạy. ' : ''}Làm tiếp`)) : null,
      due && !a ? h('a', { class: 'callout', href: '#/phong-thi/lam-lai' }, h('strong', null, `${due} câu sai đến hạn`), h('span', null, 'Làm lại')) : null,
      exams.length ? h('div', { class: 'exams' }, exams.map((e) => {
        const qs = questionsOf(e);
        const last = app.results.filter((r) => r.exam === e.id && r.mode === 'full').at(-1);
        const parts = PARTS.filter((p) => qs.some((q) => partOf(q) === p.no));
        const pick = h('select', { 'aria-label': `Part muốn luyện của ${e.title}` }, parts.map((p) => h('option', { value: p.no }, `Part ${p.no}: ${p.name}`)));
        return h('section', { class: 'exam' }, h('h2', null, e.title),
          h('p', { class: 'hint' }, `${qs.length} câu, ${e.mins.L + e.mins.R} phút.${last ? ` Lần gần nhất đúng ${last.right}/${last.total}, ngày ${date(last.t1)}.` : ' Chưa thi lần nào.'}`),
          h('div', { class: 'row' }, button('Thi cả đề', () => void start(e, 'full', qs), 'primary'),
            pick, button('Luyện Part này', () => { const no = Number(pick.value) as PartNo; void start(e, 'part', qs.filter((q) => partOf(q) === no), no); })));
      })) : h('section', { class: 'empty' }, h('h1', null, 'Chưa có đề nào'), h('p', null, 'Nạp đề từ sách bạn đã mua: file PDF, các file MP3 và đáp án.'), h('a', { class: 'btn primary', href: '#/phong-thi/nap' }, 'Nạp đề đầu tiên')));
  }
  draw();
  return { refresh: draw };
}

/** Mở PDF vào khung `host`. Lỗi mạng thì cho thử lại. */
async function mountPdf(app: App, e: Exam, host: HTMLElement, alive: () => boolean): Promise<PdfView | null> {
  fill(host, h('p', { class: 'wait' }, 'Đang mở đề…'));
  try {
    const [{ pdfView }, data] = await Promise.all([import('../pdf'), loadBinary(app.db, app.github(), file(e, e.pdf))]);
    const v = await pdfView(data, e.pages);
    if (!alive()) return v.destroy(), null;
    fill(host, v.el);
    return v;
  } catch (err) {
    console.error(err);
    return new Promise((done) => fill(host, h('div', { class: 'wait' }, h('p', null, 'Chưa mở được file PDF của đề. Kiểm tra mạng và kết nối trong Cài đặt.'), button('Thử lại', () => done(mountPdf(app, e, host, alive))))));
  }
}

/** Đọc một đoạn lời thoại. Dòng "P" là khoảng nghỉ tính bằng giây. */
async function readBlock(b: ScriptBlock, rate: number, alive: () => boolean): Promise<boolean> {
  for (const [who, text] of b.lines) {
    if (!alive()) return false;
    if (who === 'P') await new Promise((r) => setTimeout(r, Number(text) * 1000));
    else if (!(await speak(text, rate, who === 'M' || who === 'W' ? who : 'N'))) return false;
  }
  return alive();
}

function split(pdf: HTMLElement, sheet: HTMLElement): HTMLElement {
  const box = h('div', { class: 'split', 'data-tab': 'pdf' }, h('div', { class: 'tabs' }, segmented('Khung đang xem', [['pdf', 'Đề'], ['sheet', 'Phiếu trả lời']], 'pdf', (t) => (box.dataset.tab = t))), pdf, sheet);
  return box;
}

function room(app: App, root: HTMLElement, e: Exam, a: Attempt): View {
  let alive = true;
  let pdf: PdfView | null = null;
  let submitting = false;
  const full = a.mode === 'full';
  const host = h('div', { class: 'pane-pdf' });
  const timeEl = h('strong', { class: 'time', role: 'timer' });
  const phaseEl = h('span', { class: 'phase' });
  const countEl = h('span', { class: 'hint' });
  const player = h('div', { class: 'player' });
  const rows = new Map<number, HTMLElement>();
  let phase = '';

  const save = () => app.saveAttempt(a).catch(() => toast('Chưa lưu được câu trả lời. Kiểm tra dung lượng trống của máy.'));
  const drawCount = () => fill(countEl, `${Object.keys(a.ans).length}/${a.qs.length} câu${a.flag.length ? `, ${a.flag.length} đánh dấu` : ''}`);

  function choose(q: number, c: Choice): void {
    if (!canAnswer(a, e, q, Date.now())) return toast(isListening(q) ? 'Phần Listening đã khóa.' : 'Phần Reading chưa mở.');
    if (a.ans[q] === c) delete a.ans[q];
    else a.ans[q] = c;
    drawCount();
    // Ô chỉ đổi màu khi câu trả lời đã nằm trong máy.
    void save().then(() => drawRow(q));
  }
  function drawRow(q: number): void {
    const el = rows.get(q)!;
    el.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => b.setAttribute('aria-pressed', String(a.ans[q] === b.dataset.c)));
    el.querySelector('.flag')!.setAttribute('aria-pressed', String(a.flag.includes(q)));
  }
  const sheet = h('div', { class: 'pane-sheet', onkeydown: (ev: KeyboardEvent) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const q = Number((ev.target as HTMLElement).closest<HTMLElement>('[data-q]')?.dataset.q);
    if (!q) return;
    const i = a.qs.indexOf(q);
    const c = ev.key.toUpperCase() as Choice;
    const to = (n: number) => rows.get(a.qs[n])?.querySelector<HTMLElement>('[data-c]')?.focus();
    if (choicesFor(q).includes(c)) {
      if (a.ans[q] !== c) choose(q, c);
      to(i + 1);
    } else if (ev.key === 'ArrowDown') to(i + 1);
    else if (ev.key === 'ArrowUp') to(i - 1);
    else return;
    ev.preventDefault();
  } });

  for (const p of PARTS) {
    const qs = a.qs.filter((q) => partOf(q) === p.no);
    if (!qs.length) continue;
    sheet.append(h('section', { class: 'part', 'data-part': p.no }, h('h2', null, `Part ${p.no}`, h('small', null, p.name)), qs.map((q) => {
      const row = h('div', { class: 'q', 'data-q': q, role: 'group', 'aria-label': `Câu ${q}` },
        button(q, async () => {
          if (!(await pdf?.goto(q))) return toast(`Không dò được trang của câu ${q}. Bạn tự kéo tới nhé.`);
          root.querySelector<HTMLElement>('.split')!.querySelector<HTMLButtonElement>('.tabs button')!.click();
        }, 'quiet no', { title: 'Tới trang có câu này', 'aria-label': `Tới trang có câu ${q}` }),
        choicesFor(q).map((c) => h('button', { type: 'button', class: 'bubble', 'data-c': c, 'aria-pressed': 'false', onclick: () => choose(q, c) }, c)),
        button('⚑', () => { a.flag = a.flag.includes(q) ? a.flag.filter((x) => x !== q) : [...a.flag, q]; drawRow(q); drawCount(); void save(); }, 'quiet flag', { 'aria-pressed': 'false', 'aria-label': `Đánh dấu câu ${q} để xem lại` }));
      rows.set(q, row);
      return row;
    })));
  }

  async function submit(): Promise<void> {
    if (submitting) return;
    submitting = true;
    toast('');
    const now = Date.now();
    const r = finish(a, e, now);
    try {
      await app.saveResult(r, afterResult(app.mistakes, e, r, r.t1));
    } catch {
      submitting = false;
      return toast('Chưa lưu được bài. Kiểm tra dung lượng trống của máy rồi nộp lại.');
    }
    void app.syncNow();
    if (alive) location.hash = `#/phong-thi/ket-qua/${encodeURIComponent(r.id)}`;
  }
  let sure = 0;
  const submitBtn = button('Nộp bài', () => {
    const blank = a.qs.length - Object.keys(a.ans).length;
    if (Date.now() - sure > 5000) {
      sure = Date.now();
      return toast(blank ? `Còn ${blank} câu trống. Bấm Nộp bài lần nữa để nộp.` : 'Bấm Nộp bài lần nữa để nộp.');
    }
    void submit();
  }, 'primary');
  let sureR = 0;
  const toReading = button('Sang Reading', () => {
    if (Date.now() - sureR > 5000) {
      sureR = Date.now();
      return toast('Sang Reading rồi thì không sửa được Listening nữa. Bấm lần nữa để chuyển.');
    }
    toast('');
    a.tR = Date.now();
    void save();
    tick();
  });

  function tick(): void {
    const c = clock(a, e, Date.now());
    if (c.phase === 'over') return void submit();
    fill(timeEl, countdown(c.left));
    timeEl.classList.toggle('low', full && c.left < 5 * 60_000);
    if (c.phase === phase) return;
    phase = c.phase;
    fill(phaseEl, c.phase === 'L' ? 'Listening' : c.phase === 'R' ? 'Reading' : a.mode === 'redo' ? 'Làm lại câu sai' : `Luyện Part ${a.part}`);
    toReading.hidden = c.phase !== 'L' || !a.qs.some((q) => !isListening(q));
    submitBtn.hidden = !toReading.hidden;
    for (const [q, el] of rows) el.classList.toggle('locked', !canAnswer(a, e, q, Date.now()));
    if (full && c.phase === 'R') sheet.querySelector('[data-part="5"],[data-part="6"],[data-part="7"]')?.scrollIntoView({ block: 'start' });
    void drawPlayer();
  }

  let audioEl: HTMLAudioElement | null = null;
  let urls: string[] = [];
  let playing = 0;
  function silence(): void {
    playing++;
    stopSpeaking();
    audioEl?.pause();
    audioEl = null;
    urls.forEach((u) => URL.revokeObjectURL(u));
    urls = [];
  }
  const track = async (name: string) => {
    const url = URL.createObjectURL(new Blob([await loadBinary(app.db, app.github(), file(e, name))], { type: 'audio/mpeg' }));
    urls.push(url);
    return url;
  };

  async function drawPlayer(): Promise<void> {
    silence();
    fill(player);
    const need = new Set(a.qs.filter(isListening).map(partOf));
    if (!need.size || (full && phase !== 'L')) return;
    const files = e.audio.filter((x) => full || need.has(x.part as PartNo) || x.part === 0);
    const blocks = e.script.filter((b) => b.q.some((q) => a.qs.includes(q)));
    if (files.length && !full) {
      for (const f of files) {
        const el = h('audio', { controls: true, preload: 'none', 'aria-label': f.file });
        const load = button(`Mở ${f.part ? `âm thanh Part ${f.part}` : f.file}`, async () => {
          try {
            el.src = await track(f.file);
            load.replaceWith(el);
            await el.play();
          } catch { toast('Chưa mở được file MP3. Kiểm tra mạng và kết nối trong Cài đặt.'); }
        });
        player.append(load);
      }
    } else if (files.length) playFull(files.map((f) => f.file));
    else if (blocks.length && canSpeak()) {
      if (full) speakFull(blocks);
      else player.append(...blocks.map((b) => button(`Nghe câu ${b.q[0]}${b.q.length > 1 ? `–${b.q.at(-1)}` : ''}`, () => {
        const mine = ++playing;
        void readBlock({ ...b, lines: b.lines.filter(([w]) => w !== 'P') }, app.settings.rate, () => alive && mine === playing);
      }, '', { 'data-listen': '' })));
    } else fill(player, h('p', { class: 'hint' }, blocks.length ? 'Máy này không có giọng tiếng Anh để đọc lời thoại.' : 'Đề này không có file nghe.'));
  }

  /** Khi thi: phát lần lượt, không tua, không dừng. Tải lại trang thì nghe tiếp từ chỗ cũ. */
  function playFull(names: string[]): void {
    const mine = playing;
    const line = h('span', { role: 'status' });
    const run = async (): Promise<void> => {
      go.remove();
      try {
        while (a.audio.i < names.length) {
          fill(line, `Đang phát file ${a.audio.i + 1}/${names.length}`);
          const el = new Audio(await track(names[a.audio.i]));
          if (!alive || mine !== playing) return;
          audioEl = el;
          el.currentTime = a.audio.at;
          let saved = a.audio.at;
          el.ontimeupdate = () => {
            if (audioEl !== el) return;
            a.audio.at = el.currentTime;
            if (Math.abs(el.currentTime - saved) > 2) void save(), (saved = el.currentTime);
          };
          await new Promise<void>((ok, bad) => { el.onended = () => ok(); el.onerror = () => bad(new Error('mp3')); el.play().catch(bad); });
          if (!alive || mine !== playing) return;
          a.audio = { i: a.audio.i + 1, at: 0 };
          await save();
        }
        fill(line, 'Đã phát hết phần nghe.');
      } catch {
        if (!alive || mine !== playing) return;
        fill(line, 'Chưa phát được file MP3. ');
        player.append(go);
      }
    };
    const go = button(a.audio.i || a.audio.at ? 'Nghe tiếp' : 'Bắt đầu nghe', () => void run(), 'primary');
    if (a.audio.i >= names.length) return fill(player, 'Đã phát hết phần nghe.');
    fill(player, go, line);
  }

  function speakFull(blocks: ScriptBlock[]): void {
    const mine = playing;
    const line = h('span', { role: 'status' });
    const ok = () => alive && mine === playing;
    const run = async () => {
      go.remove();
      while (a.audio.i < blocks.length) {
        const b = blocks[a.audio.i];
        fill(line, `Đang đọc câu ${b.q[0]}${b.q.length > 1 ? `–${b.q.at(-1)}` : ''}`);
        if (!(await readBlock(b, 1, ok))) {
          if (ok()) fill(line, 'Giọng đọc bị ngắt. '), player.append(go);
          return;
        }
        a.audio = { i: a.audio.i + 1, at: 0 };
        await save();
      }
      fill(line, 'Đã đọc hết phần nghe.');
    };
    const go = button(a.audio.i ? 'Nghe tiếp' : 'Bắt đầu nghe', () => void run(), 'primary', { 'data-listen': '' });
    if (a.audio.i >= blocks.length) return fill(player, 'Đã đọc hết phần nghe.');
    fill(player, go, line);
  }

  root.classList.add('room');
  fill(root, h('header', { class: 'room-head' }, h('div', null, h('h1', null, e.title), h('p', null, phaseEl, ' ', countEl)), timeEl, h('div', { class: 'row' }, toReading, submitBtn)), player, split(host, sheet));
  a.qs.forEach(drawRow);
  drawCount();
  tick();
  const timer = setInterval(tick, 500);
  const off = onVoices(() => { if (!e.audio.length) void drawPlayer(); });
  void mountPdf(app, e, host, () => alive).then((v) => {
    pdf = v;
    void v?.goto(a.qs[0]);
  });
  return { leave: () => { alive = false; clearInterval(timer); off(); silence(); pdf?.destroy(); } };
}

function review(app: App, root: HTMLElement, id: string): View {
  const r = app.results.find((x) => x.id === id);
  const e = r && app.exams.get(r.exam);
  if (!r || !e) {
    fill(root, h('section', { class: 'empty' }, h('h1', null, 'Không thấy bài này'), h('p', null, 'Bài hoặc đề của nó chưa được tải về máy.'), h('a', { class: 'btn', href: '#/phong-thi' }, 'Về Phòng thi')));
    return { refresh: () => { if (app.results.some((x) => x.id === id && app.exams.has(x.exam))) dispatchEvent(new Event('hashchange')); } };
  }
  let alive = true;
  let pdf: PdfView | null = null;
  const qs = r.qs ?? questionsOf(e);
  const s = grade(e.key, r.ans, qs);
  const points = r.mode === 'full' ? scaled(e, s) : null;
  const host = h('div', { class: 'pane-pdf' });
  const wrong = qs.filter((q) => r.ans[q] !== e.key[q]);
  let playing = 0;

  const item = (q: number) => {
    const m = `${e.id}:${q}`;
    const block = e.script.find((b) => b.q.includes(q));
    const reason = h('select', { 'aria-label': `Lý do sai câu ${q}`, onchange: () => void app.setReason(m, reason.value) }, h('option', { value: '' }, 'Lý do sai…'), REASONS.map((x) => h('option', { value: x }, x)));
    reason.value = app.mistakes[m]?.reason ?? '';
    return h('li', { class: 'miss' }, h('div', { class: 'row' },
      button(`Câu ${q}`, () => void pdf?.goto(q).then((ok) => { if (ok) root.querySelector<HTMLButtonElement>('.tabs button')!.click(); }), 'quiet no'),
      h('span', null, r.ans[q] ? ['Bạn chọn ', h('s', null, r.ans[q])] : 'Bỏ trống', ', đáp án ', h('strong', null, e.key[q])), app.mistakes[m] ? reason : null),
      block ? h('details', null, h('summary', null, 'Lời thoại'),
        canSpeak() ? button('Nghe lại', () => { const mine = ++playing; void readBlock({ ...block, lines: block.lines.filter(([w]) => w !== 'P') }, app.settings.rate, () => alive && mine === playing); }, 'quiet', { 'data-listen': '' }) : null,
        h('div', { lang: 'en' }, block.lines.filter(([w]) => w !== 'P').map(([w, t]) => h('p', null, w !== 'N' ? h('b', null, `${w}: `) : null, t)))) : null);
  };
  const sheet = h('div', { class: 'pane-sheet' },
    h('p', { class: 'score' }, h('strong', null, `${r.right}/${r.total}`), ' câu đúng'),
    points ? h('p', null, 'Điểm quy đổi: ', h('strong', null, points.total), ` (Listening ${points.L}, Reading ${points.R})`) : null,
    h('p', { class: 'hint' }, `${countdown(r.t1 - r.t0)}, ngày ${date(r.t1)}`),
    h('table', null, h('tbody', null, PARTS.filter((p) => s.byPart[p.no]).map((p) => { const x = s.byPart[p.no]!; return h('tr', null, h('th', { scope: 'row' }, `Part ${p.no}`), h('td', null, p.name), h('td', { class: 'num' }, `${x.right}/${x.total}`), h('td', { class: 'num' }, percent(x.right, x.total))); }))),
    wrong.length ? [h('h2', null, `${wrong.length} câu sai`), h('p', { class: 'hint' }, 'Các câu này vào sổ lỗi và quay lại sau 3, 7, 21 ngày.'), h('ul', { class: 'misses' }, wrong.map(item))] : h('h2', null, 'Không sai câu nào'));
  root.classList.add('room');
  fill(root, h('header', { class: 'room-head' }, h('div', null, h('h1', null, `Kết quả: ${e.title}`)), h('a', { class: 'btn', href: '#/phong-thi' }, 'Về Phòng thi')), split(host, sheet));
  root.querySelectorAll<HTMLButtonElement>('.tabs button')[1].click();
  void mountPdf(app, e, host, () => alive).then((v) => (pdf = v));
  return { leave: () => { alive = false; playing++; stopSpeaking(); pdf?.destroy(); } };
}

