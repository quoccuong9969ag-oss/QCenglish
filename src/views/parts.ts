import type { App } from '../app';
import { meaning, oxfordUrl, type Word } from '../core/words';
import { canSpeak, speak } from '../speech';
import { button, h } from '../ui';

export const POS: Record<string, string> = {
  n: 'danh từ', v: 'động từ', adj: 'tính từ', adv: 'trạng từ', prep: 'giới từ', conj: 'liên từ', pron: 'đại từ', det: 'từ hạn định',
  exclam: 'thán từ', number: 'số từ', 'modal v': 'động từ khuyết thiếu', 'auxiliary v': 'trợ động từ', 'indefinite article': 'mạo từ',
  'definite article': 'mạo từ', 'infinitive marker': 'dấu hiệu nguyên thể',
};
export const posName = (p: string): string => POS[p] ?? p;

export const listenButton = (app: App, text: string, label = 'Nghe'): HTMLElement | null =>
  canSpeak() ? button(label, () => void speak(text, app.settings.rate), 'quiet', { 'data-listen': '' }) : null;

export const oxfordLink = (w: Word): HTMLElement =>
  h('a', { class: 'btn quiet', href: oxfordUrl(w.w), target: '_blank', rel: 'noopener noreferrer' }, 'Mở Oxford');

export const meanings = (app: App, w: Word): HTMLElement =>
  h('ul', { class: 'meanings' }, meaning(w, app.edits).map(([p, vi]) => h('li', null, h('span', { class: 'pos' }, posName(p)), ' ', vi)));

export function sourceNote(app: App, w: Word): string {
  const vi = app.edits[w.id]?.vi ? 'bạn đã sửa' : w.src === 'wikt' ? 'Wiktionary' : 'AI soạn';
  const ex = w.exsrc === 'tatoeba' ? 'Tatoeba' : w.exsrc === 'ai' ? 'AI soạn' : '';
  return `Nghĩa: ${vi}${ex ? `. Ví dụ: ${ex}` : ''}.`;
}

/** Hộp thoại sửa nghĩa. Mỗi dòng một nghĩa. */
export function editMeaning(app: App, w: Word, done: () => void): void {
  const now = meaning(w, app.edits);
  const kinds = [...new Set([...w.pos.map((p) => p[0]), ...now.map((m) => m[0])])];
  const boxes = kinds.map((k) => [k, h('textarea', { rows: 3, value: now.filter((m) => m[0] === k).map((m) => m[1]).join('\n') })] as const);
  const error = h('p', { class: 'error', role: 'alert' });
  const dlg: HTMLDialogElement = h('dialog', { 'aria-labelledby': 'edit-title' },
    h('h2', { id: 'edit-title' }, `Sửa nghĩa của “${w.w}”`),
    h('p', { class: 'hint' }, 'Mỗi dòng một nghĩa.'),
    boxes.map(([k, b]) => h('label', { class: 'field' }, h('span', { class: 'label' }, posName(k)), b)),
    error,
    h('div', { class: 'row' },
      button('Lưu nghĩa', async () => {
        const vi = boxes.flatMap(([k, b]) => b.value.split('\n').map((s) => s.trim()).filter(Boolean).map((s) => [k, s] as [string, string]));
        if (!vi.length) return void (error.textContent = 'Cần ít nhất một nghĩa.');
        await app.edit(w.id, { vi });
        dlg.close();
        done();
      }, 'primary'),
      button('Hủy', () => dlg.close())),
  );
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

export const noWords = (app: App): HTMLElement =>
  h('section', { class: 'empty' },
    h('h1', null, app.conn ? 'Chưa có kho từ' : 'Kết nối kho dữ liệu để bắt đầu'),
    h('p', null, app.conn ? (app.sync.state === 'error' ? app.sync.text : 'Trang đang tải kho từ từ GitHub. Lần đầu mất vài giây.') : 'Kho từ và lịch học nằm trong kho riêng của bạn trên GitHub. Dán mã truy cập một lần cho mỗi thiết bị.'),
    h('a', { class: 'btn primary', href: '#/cai-dat' }, 'Mở Cài đặt'));
