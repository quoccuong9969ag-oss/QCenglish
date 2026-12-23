import { parseKey, parseScale, partOf, PARTS, type Exam } from '../core/exam';
import type { Render } from '../main';
import { putDoc } from '../store/local';
import { button, field, fill, h, toast } from '../ui';

const LIMIT = 100 * 1024 * 1024;
const names = (a: number[]) => (a.length > 12 ? `${a.slice(0, 12).join(', ')} và ${a.length - 12} câu nữa` : a.join(', '));
const size = (n: number) => `${Math.max(0.1, n / 1048576).toFixed(1)} MB`;

export const render: Render = (app, root) => {
  let pdf: File | null = null;
  let mp3: { file: File; part: number }[] = [];
  const title = h('input', { type: 'text', placeholder: 'Ví dụ: ETS 2024 Test 1', maxlength: 80 });
  const from = h('input', { type: 'number', min: 1, value: '1', inputmode: 'numeric' });
  const to = h('input', { type: 'number', min: 1, value: '', inputmode: 'numeric' });
  const minL = h('input', { type: 'number', min: 0, max: 200, value: '45', inputmode: 'numeric' });
  const minR = h('input', { type: 'number', min: 0, max: 200, value: '75', inputmode: 'numeric' });
  const files = h('div', { class: 'files' });
  const report = h('div', { class: 'report', 'aria-live': 'polite' });
  const key = h('textarea', { rows: 6, spellcheck: 'false', placeholder: '1A 2C 3B … hoặc chuỗi 200 chữ cái', oninput: () => check() });
  const scaleL = h('textarea', { rows: 4, placeholder: '100 495\n96-99 480-490' });
  const scaleR = h('textarea', { rows: 4, placeholder: '100 495\n96-99 470-485' });
  const input = h('input', { type: 'file', multiple: true, accept: '.pdf,.mp3,application/pdf,audio/mpeg', onchange: () => { void take([...(input.files ?? [])]); input.value = ''; } });
  const drop = h('label', { class: 'drop', ondragover: (e: DragEvent) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'),
    ondrop: (e: DragEvent) => { e.preventDefault(); drop.classList.remove('over'); void take([...(e.dataTransfer?.files ?? [])]); } },
  h('strong', null, 'Kéo thả file PDF và MP3 vào đây'), h('span', { class: 'hint' }, 'hoặc bấm để chọn file, mỗi file dưới 100 MB'), input);

  async function take(list: File[]): Promise<void> {
    for (const f of list) {
      if (f.size >= LIMIT) toast(`“${f.name}” nặng ${size(f.size)}. GitHub chỉ nhận file dưới 100 MB.`);
      else if (/\.pdf$/i.test(f.name)) {
        try {
          const n = await (await import('../pdf')).pageCount(await f.arrayBuffer());
          pdf = f;
          to.value = String(n);
          to.max = String(n);
          if (!title.value) title.value = f.name.replace(/\.pdf$/i, '');
        } catch {
          toast(`Không đọc được “${f.name}”. File có thể bị hỏng hoặc có mật khẩu.`);
        }
      } else if (/\.mp3$/i.test(f.name)) {
        const part = Number(f.name.match(/part\s*[-_]?\s*([1-4])/i)?.[1] ?? 0);
        mp3 = [...mp3.filter((x) => x.file.name !== f.name), { file: f, part }].sort((a, b) => a.part - b.part || a.file.name.localeCompare(b.file.name, 'en', { numeric: true }));
      } else toast(`Bỏ qua “${f.name}”: chỉ nhận PDF và MP3.`);
    }
    drawFiles();
  }
  function drawFiles(): void {
    fill(files, pdf ? h('div', { class: 'row' }, h('span', null, `${pdf.name}, ${size(pdf.size)}`)) : null, mp3.map((m) => {
      const s = h('select', { 'aria-label': `Part của ${m.file.name}`, onchange: () => (m.part = Number(s.value)) }, h('option', { value: 0 }, 'Cả phần nghe'), [1, 2, 3, 4].map((p) => h('option', { value: p }, `Part ${p}`)));
      s.value = String(m.part);
      return h('div', { class: 'row' }, h('span', null, `${m.file.name}, ${size(m.file.size)}`), s, button('Bỏ', () => { mp3 = mp3.filter((x) => x !== m); drawFiles(); }, 'quiet'));
    }));
  }
  function check(): ReturnType<typeof parseKey> {
    const r = parseKey(key.value);
    const qs = Object.keys(r.key).map(Number);
    const parts = PARTS.map((p) => [p.no, qs.filter((q) => partOf(q) === p.no).length]).filter((x) => x[1]);
    fill(report,
      qs.length ? h('p', null, h('strong', null, `Đọc được ${qs.length} câu`), `: ${parts.map(([p, n]) => `Part ${p} có ${n}`).join(', ')}.`) : null,
      r.dup.length ? h('p', { class: 'error' }, `Trùng câu ${names(r.dup)}. Xóa bớt để mỗi câu có một đáp án.`) : null,
      r.bad.length ? h('p', { class: 'error' }, `Không hiểu: ${r.bad.slice(0, 8).join(', ')}.`) : null,
      r.missing.length ? h('p', { class: 'warn' }, `Thiếu câu ${names(r.missing)}. Vẫn nạp được, các câu này sẽ không có trong đề.`) : null);
    return r;
  }

  async function submit(ev: Event): Promise<void> {
    ev.preventDefault();
    const r = check();
    const qs = Object.keys(r.key).map(Number);
    const pages: [number, number] = [Math.round(Number(from.value)), Math.round(Number(to.value))];
    if (!pdf) return toast('Cần chọn file PDF của đề.');
    if (!title.value.trim()) return toast('Cần đặt tên cho đề.');
    if (!qs.length) return toast('Cần dán đáp án.');
    if (r.dup.length || r.bad.length) return toast('Sửa các lỗi trong đáp án rồi nạp lại.');
    if (!(pages[0] >= 1 && pages[1] >= pages[0] && pages[1] <= Number(to.max))) return toast(`Trang của đề phải nằm trong khoảng 1 đến ${to.max}.`);
    const [L, R] = [scaleL, scaleR].map((x) => parseScale(x.value));
    if (!!L !== !!R) return toast('Bảng quy đổi cần đủ cả Listening và Reading, hoặc để trống cả hai.');
    if ((scaleL.value.trim() && !L) || (scaleR.value.trim() && !R)) return toast('Không đọc được bảng quy đổi. Mỗi dòng gồm số câu đúng và điểm.');
    const mins = { L: qs.some((q) => q <= 100) ? Number(minL.value) : 0, R: qs.some((q) => q > 100) ? Number(minR.value) : 0 };
    if (!(mins.L + mins.R > 0)) return toast('Thời gian làm bài phải lớn hơn 0 phút.');
    const slug = title.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'de';
    const id = app.exams.has(slug) ? `${slug}-${Date.now().toString(36)}` : slug;
    const exam: Exam = { id, title: title.value.trim(), pdf: 'de.pdf', pages, mins, key: r.key, audio: mp3.map((m, i) => ({ file: `p${i + 1}.mp3`, part: m.part })), script: [], scale: L && R ? { L, R } : null };
    save.disabled = true;
    try {
      await putDoc(app.db, `exams/${id}/de.pdf`, await pdf.arrayBuffer());
      for (const [i, m] of mp3.entries()) await putDoc(app.db, `exams/${id}/p${i + 1}.mp3`, await m.file.arrayBuffer());
      await putDoc(app.db, `exams/${id}/exam.json`, exam);
      app.exams.set(id, exam);
      toast(`Đã nạp “${exam.title}”.`);
      location.hash = '#/phong-thi';
      void app.syncNow();
    } catch {
      save.disabled = false;
      toast('Không đủ chỗ trống trên máy để lưu đề này.');
    }
  }
  const save = h('button', { class: 'btn primary', type: 'submit' }, 'Nạp đề');
  fill(root, h('div', { class: 'title' }, h('h1', null, 'Nạp đề'), h('a', { class: 'btn', href: '#/phong-thi' }, 'Về Phòng thi')),
    h('form', { onsubmit: (e: Event) => void submit(e) }, drop, files, field('Tên đề', title),
      h('div', { class: 'pair' }, field('Trang đầu của đề', from), field('Trang cuối của đề', to)),
      h('p', { class: 'hint' }, 'Khi thi chỉ hiện các trang này. Dừng trước trang đáp án và lời thoại.'),
      field('Đáp án', key, 'Nhận “1A 2C”, “1. A” hoặc chuỗi 200 chữ cái.'), report,
      h('div', { class: 'pair' }, field('Phút cho Listening', minL), field('Phút cho Reading', minR)),
      h('details', null, h('summary', null, 'Bảng quy đổi điểm (không bắt buộc)'), h('p', { class: 'hint' }, 'Chép từ sách, mỗi dòng gồm số câu đúng rồi đến điểm. Không có bảng thì trang chỉ hiện số câu đúng.'), h('div', { class: 'pair' }, field('Listening', scaleL), field('Reading', scaleR))),
      h('div', { class: 'row' }, save)));
  return {};
};
