import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { button, fill, h } from './ui';

pdfjs.GlobalWorkerOptions.workerSrc = worker;
const assets = `${import.meta.env.BASE_URL}pdfjs/`;

const open = (data: ArrayBuffer) =>
  // PDF.js lấy luôn vùng nhớ của `data`, nên phải đưa bản sao.
  pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), standardFontDataUrl: `${assets}standard_fonts/`, wasmUrl: `${assets}wasm/`, iccUrl: `${assets}iccs/` });

export async function pageCount(data: ArrayBuffer): Promise<number> {
  const task = open(data);
  try {
    return (await task.promise).numPages;
  } finally {
    await task.destroy();
  }
}

export interface PdfView { el: HTMLElement; goto(q: number): Promise<boolean>; destroy(): void }

/** Khung xem PDF, chỉ có các trang từ `from` đến `to`. Trang nào hiện ra mới vẽ. */
export async function pdfView(data: ArrayBuffer, [from, to]: [number, number]): Promise<PdfView> {
  const task = open(data);
  const doc = await task.promise;
  const last = Math.min(to, doc.numPages);
  const first = Math.min(Math.max(1, from), last);
  const base = (await doc.getPage(first)).getViewport({ scale: 1 });
  let zoom = 1;
  let dead = false;
  const visible = new Set<HTMLElement>();
  const drawing = new Map<HTMLElement, { cancel(): void }>();
  const pages: HTMLElement[] = [];
  const scroller = h('div', { class: 'pdf-scroll', tabindex: 0, 'aria-label': 'Đề thi' });
  const label = h('span', { class: 'hint' });

  async function draw(box: HTMLElement): Promise<void> {
    const width = box.clientWidth;
    if (dead || !width || box.dataset.drawn === String(width)) return;
    box.dataset.drawn = String(width);
    drawing.get(box)?.cancel();
    const page = await doc.getPage(Number(box.dataset.page));
    if (dead || box.dataset.drawn !== String(width)) return;
    const size = page.getViewport({ scale: 1 });
    // Safari trên iPhone từ chối canvas quá lớn, nên giới hạn khoảng 8 triệu điểm ảnh.
    const ratio = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(8e6 / (width * width * (size.height / size.width))));
    const viewport = page.getViewport({ scale: (width / size.width) * ratio });
    const canvas = h('canvas', { role: 'img', 'aria-label': `Trang ${box.dataset.page}` });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const job = page.render({ canvas, viewport });
    drawing.set(box, job);
    try {
      await job.promise;
      box.style.aspectRatio = `${size.width} / ${size.height}`;
      box.replaceChildren(canvas);
    } catch (e) {
      if ((e as Error).name !== 'RenderingCancelledException') {
        console.error(e);
        fill(box, h('p', null, 'Không vẽ được trang này.'));
      }
    }
  }

  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const box = e.target as HTMLElement;
      if (e.isIntersecting) {
        visible.add(box);
        void draw(box);
      } else {
        visible.delete(box);
        // Bỏ trang đã khuất xa để đỡ tốn bộ nhớ.
        delete box.dataset.drawn;
        box.replaceChildren();
      }
    }
    const top = pages.find((p) => visible.has(p));
    if (top) fill(label, `Trang ${top.dataset.page}/${last}`);
  }, { root: scroller, rootMargin: '600px 0px' });

  for (let n = first; n <= last; n++) {
    const box = h('div', { class: 'pdf-page', 'data-page': n });
    box.style.aspectRatio = `${base.width} / ${base.height}`;
    pages.push(box);
    scroller.append(box);
    seen.observe(box);
  }
  const redraw = () => visible.forEach((b) => void draw(b));
  const size = new ResizeObserver(redraw);
  size.observe(scroller);
  const setZoom = (z: number) => {
    const at = scroller.scrollTop / Math.max(1, scroller.scrollHeight);
    zoom = Math.min(3, Math.max(0.5, z));
    for (const p of pages) p.style.width = `${zoom * 100}%`;
    scroller.scrollTop = at * scroller.scrollHeight;
    redraw();
  };

  let where: Promise<Map<number, number>> | null = null;
  /** Trang chứa mỗi câu, dò theo số câu đứng đầu dòng, ví dụ "101.". */
  const locate = async () => {
    const map = new Map<number, number>();
    for (let n = first; n <= last; n++) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      const text = items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : ' ') : '')).join('');
      for (const m of text.matchAll(/(?:^|\s)(\d{1,3})\s?\.(?=\s|$)/g)) if (!map.has(Number(m[1]))) map.set(Number(m[1]), n);
    }
    return map;
  };

  const el = h('div', { class: 'pdf' }, h('div', { class: 'pdf-bar' }, label, button('−', () => setZoom(zoom - 0.25), 'quiet', { 'aria-label': 'Thu nhỏ' }), button('+', () => setZoom(zoom + 0.25), 'quiet', { 'aria-label': 'Phóng to' })), scroller);
  return {
    el,
    async goto(q) {
      const n = (await (where ??= locate())).get(q);
      const box = pages.find((p) => p.dataset.page === String(n));
      if (box) scroller.scrollTo({ top: box.offsetTop - scroller.offsetTop });
      return !!box;
    },
    destroy() {
      dead = true;
      seen.disconnect();
      size.disconnect();
      void task.destroy();
    },
  };
}
