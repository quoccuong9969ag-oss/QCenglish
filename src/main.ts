import '@fontsource/be-vietnam-pro/vietnamese-400.css';
import '@fontsource/be-vietnam-pro/latin-400.css';
import '@fontsource/be-vietnam-pro/vietnamese-600.css';
import '@fontsource/be-vietnam-pro/latin-600.css';
import './styles/base.css';
import { App } from './app';
import { stopSpeaking } from './speech';
import { fill, h, toast } from './ui';

export interface View {
  /** Dọn dẹp khi rời màn hình. */
  leave?: () => void;
  /** Dữ liệu mới từ GitHub. Không khai báo thì giữ nguyên màn hình để không làm gián đoạn. */
  refresh?: () => void;
}
export type Render = (app: App, root: HTMLElement, args: string[]) => View | Promise<View>;

const ROUTES: { path: string; label: [string, string]; load: () => Promise<Render> }[] = [
  { path: 'hom-nay', label: ['Hôm', 'nay'], load: async () => (await import('./views/today')).render },
  { path: 'tu-vung', label: ['Từ', 'vựng'], load: async () => (await import('./views/words')).render },
  { path: 'phong-thi', label: ['Phòng', 'thi'], load: async () => (await import('./views/exam')).render },
  { path: 'nghe-chep', label: ['Nghe', 'chép'], load: async () => (await import('./views/listen')).render },
  { path: 'thong-ke', label: ['Thống', 'kê'], load: async () => (await import('./views/stats')).render },
  { path: 'cai-dat', label: ['Cài', 'đặt'], load: async () => (await import('./views/settings')).render },
];

const app = new App();
const main = h('main', { id: 'main', tabindex: '-1' });
const nav = h('nav', { 'aria-label': 'Màn hình chính' });
const status = h('a', { class: 'sync', href: '#/cai-dat', role: 'status' });
let view: View = {};
let visit = 0;

function drawSync(): void {
  const { state, pending } = app.sync;
  const wait = pending ? `${pending} lượt chưa gửi` : '';
  const text = !app.conn ? wait || 'Chưa kết nối' : state === 'busy' ? 'Đang đồng bộ' : state === 'error' ? `Lỗi đồng bộ${pending ? `, ${wait}` : ''}` : wait || 'Đã gửi hết';
  status.dataset.state = app.conn ? state : 'off';
  fill(status, text);
}

async function go(): Promise<void> {
  const mine = ++visit;
  const [path, ...args] = location.hash.replace(/^#\//, '').split('/').map(decodeURIComponent);
  const route = ROUTES.find((r) => r.path === path) ?? ROUTES[0];
  view.leave?.();
  view = {};
  stopSpeaking();
  delete main.dataset.at;
  fill(nav, ROUTES.map((r) => h('a', { href: `#/${r.path}`, 'aria-current': r === route ? 'page' : null }, h('span', null, r.label[0]), ' ', h('span', null, r.label[1]))));
  document.title = `${route.label.join(' ')} · QCenglish`;
  try {
    const render = await route.load();
    if (mine !== visit) return;
    const root = h('div', { class: `view ${route.path}` });
    main.replaceChildren(root);
    scrollTo(0, 0);
    const next = await render(app, root, args);
    if (mine !== visit) return next.leave?.();
    view = next;
    main.dataset.at = location.hash;
  } catch (e) {
    console.error(e);
    if (mine === visit) fill(main, h('div', { class: 'view' }, h('h1', null, 'Không mở được màn hình này'), h('p', null, 'Kiểm tra mạng rồi tải lại trang. Dữ liệu học của bạn vẫn còn trên máy.')));
  }
}

async function start(): Promise<void> {
  const root = document.getElementById('app')!;
  fill(root, h('header', { class: 'bar' }, h('a', { class: 'brand', href: '#/hom-nay' }, 'QCenglish'), nav, status), main);
  await app.open();
  drawSync();
  app.addEventListener('sync', drawSync);
  app.addEventListener('data', () => view.refresh?.());
  addEventListener('hashchange', () => void go());
  await go();

  void navigator.storage?.persist?.();
  const flush = () => {
    if (app.sync.pending) void app.syncNow();
  };
  document.addEventListener('visibilitychange', () => (document.hidden ? flush() : void app.syncNow()));
  addEventListener('pagehide', flush);
  addEventListener('online', () => void app.syncNow());
  setInterval(flush, 5 * 60_000);
  void app.syncNow();
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.error);
}

start().catch((e: unknown) => {
  console.error(e);
  toast('Trình duyệt không cho lưu dữ liệu. Hãy tắt chế độ ẩn danh rồi mở lại.');
});
