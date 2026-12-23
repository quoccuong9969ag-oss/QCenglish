import { expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname } from 'node:path';
import { FakeGitHub } from './fake-github';
import { range, word } from './data';

/** PDF nhỏ tự dựng, mỗi trang ghi các câu cho trước. */
export function makePdf(pages: string[][]): Buffer {
  const objs: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')}] >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  for (const [i, lines] of pages.entries()) {
    const s = `BT /F1 18 Tf 60 780 Td 26 TL ${lines.map((l) => `(${l}) Tj T*`).join(' ')} ET`;
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${5 + i * 2} 0 R /Resources << /Font << /F1 3 0 R >> >> >>`, `<< /Length ${s.length} >>\nstream\n${s}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const at = objs.map((o, i) => {
    const pos = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return pos;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

/** Giọng đọc giả, ghi lại những gì đã đọc vào window.spoken. */
const fakeVoice = () => {
  const spoken: { text: string; rate: number }[] = [];
  const voice = { name: 'Giả', lang: 'en-US', default: true, localService: true, voiceURI: 'x' };
  Object.assign(window, { spoken, SpeechSynthesisUtterance: class { constructor(public text: string) {} } });
  Object.defineProperty(window, 'speechSynthesis', { value: {
    getVoices: () => [voice], cancel() {}, addEventListener() {},
    speak(u: { text: string; rate: number; onend: () => void }) { spoken.push({ text: u.text, rate: u.rate }); setTimeout(() => u.onend(), 5); },
  } });
};
const noVoice = () => Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak() {}, addEventListener() {} } });

export async function plug(ctx: BrowserContext, hub: FakeGitHub): Promise<void> {
  await ctx.route('https://api.github.com/**', async (route) => {
    if (hub.offline) return route.abort('internetdisconnected');
    const q = route.request();
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, x-github-api-version', 'access-control-allow-methods': 'GET, PUT', 'access-control-expose-headers': '*' };
    if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (q.method() === 'PUT') await hub.hold;
    const r = hub.handle(q.method(), q.url(), q.headers().authorization, q.headers().accept ?? '', q.postData());
    return route.fulfill({ status: r.status, body: r.body, headers: { ...cors, 'content-type': r.type, ...r.headers } });
  });
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };

/** Máy chủ riêng cho một kiểm thử, để tắt được giữa chừng. */
export async function serveDist(): Promise<{ url: string; worker: boolean; close(): Promise<void> }> {
  const site = { url: '', worker: false, close: () => Promise.resolve() };
  const server = createServer((req, res) => {
    const path = new URL(req.url!, 'http://x').pathname.replace('/QCenglish/', '') || 'index.html';
    const file = `dist/${path}`;
    if (path.includes('..') || !existsSync(file) || (path === 'sw.js' && !site.worker)) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', vary: 'Origin' }).end(readFileSync(file));
  });
  await new Promise<void>((ok) => server.listen(0, 'localhost', ok));
  site.url = `http://localhost:${(server.address() as AddressInfo).port}/QCenglish/`;
  site.close = () => new Promise<void>((ok) => {
    server.close(() => ok());
    server.closeAllConnections();
  });
  return site;
}

/** Mở một màn hình và đợi nó vẽ xong. */
export async function open(page: Page, hash: string, base = ''): Promise<void> {
  await page.goto(base + hash);
  await expect(page.locator(`main[data-at="${hash}"]`)).toBeAttached();
}

export async function connect(page: Page, device = 'may-thu', token = 'ma-thu', base = ''): Promise<void> {
  await open(page, '#/cai-dat', base);
  await page.getByLabel('Mã truy cập GitHub').fill(token);
  await page.getByLabel('Kho dữ liệu').fill('chu/kho');
  await page.getByLabel('Tên thiết bị').fill(device);
  await page.getByRole('button', { name: 'Lưu và kiểm tra' }).click();
}
export const ready = (page: Page) => expect(page.locator('.state')).toContainText('Mọi lượt đã gửi');

export const test = base.extend<{ hub: FakeGitHub; voice: boolean; errors: string[] }>({
  voice: [true, { option: true }],
  hub: async ({}, use) => {
    const hub = new FakeGitHub();
    hub.set('README.md', 'kho thử');
    hub.set('words/oxford.json', JSON.stringify(range(1, 60).map((i) => word(i, i <= 40 ? 'A1' : 'B2'))));
    await use(hub);
  },
  errors: async ({}, use) => use([]),
  context: async ({ context, hub, voice }, use) => {
    await context.addInitScript(voice ? fakeVoice : noVoice);
    await plug(context, hub);
    await use(context);
  },
  page: async ({ page, errors }, use) => {
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await use(page);
  },
});
export { expect, FakeGitHub };
