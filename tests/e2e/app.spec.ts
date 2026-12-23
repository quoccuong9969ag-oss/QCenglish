import { parseLog } from '../../src/core/log';
import type { Exam } from '../../src/core/exam';
import { exam, range, word } from '../fixtures/data';
import { connect, expect, FakeGitHub, makePdf, open, plug, ready, serveDist, test } from '../fixtures/page';
import type { Page } from '@playwright/test';

const SCREENS = ['hom-nay', 'tu-vung', 'phong-thi', 'nghe-chep', 'thong-ke', 'cai-dat'];
const lines = (hub: FakeGitHub) => [...hub.files].filter(([p]) => p.startsWith('log/')).flatMap(([, b]) => parseLog(b.toString()));
const card = (page: Page) => page.locator('.card .word mark');
/** Xem các thẻ giới thiệu cho tới khi gặp thẻ hỏi. */
async function toAsk(page: Page): Promise<void> {
  await expect(page.locator('.card')).toBeVisible();
  await expect(page.locator('.actions.four')).toHaveCount(0);
  while (await page.getByRole('button', { name: 'Đã xem, thẻ tiếp' }).isVisible()) await page.getByRole('button', { name: 'Đã xem, thẻ tiếp' }).click();
}

function putExam(hub: FakeGitHub, extra: Partial<Exam> = {}): Exam {
  const qs = [...range(1, 2), ...range(7, 8), ...range(32, 34), ...range(101, 105)];
  const e = exam('de-thu', qs, { title: 'Đề thử', pages: [1, 2], mins: { L: 10, R: 20 }, ...extra });
  hub.set('exams/de-thu/exam.json', JSON.stringify(e));
  hub.files.set('exams/de-thu/de.pdf', makePdf([['1. Look', '2. Look', '32. Why'], ['101. The ---- is', '105. Go'], ['DAP AN: 1 A']]));
  return e;
}

test.describe('khung', () => {
  test('6 màn hình: không tràn ngang ở 375 px, chữ và nút đủ lớn, không lỗi console', async ({ page, hub, errors }) => {
    putExam(hub);
    await page.setViewportSize({ width: 375, height: 740 });
    for (const linked of [false, true]) {
      if (linked) {
        await connect(page);
        await ready(page);
      }
      for (const s of [...SCREENS, 'phong-thi/nap', 'tu-vung/sang']) {
        await open(page, `#/${s}`);
        await expect(page.locator('.view h1').first()).toBeAttached();
        const bad = await page.evaluate(() => {
          const out: string[] = [];
          const w = document.documentElement.scrollWidth;
          if (w > innerWidth) out.push(`tràn ${w}`);
          for (const el of document.querySelectorAll<HTMLElement>('button, .btn, nav a, select, input:not([type=file]), textarea')) {
            const r = el.getBoundingClientRect();
            if (r.width && r.height < 43.9) out.push(`thấp ${r.height} ${el.textContent}`);
          }
          for (const el of document.querySelectorAll<HTMLElement>('#app *')) {
            const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
            if (own && el.getClientRects().length && parseFloat(getComputedStyle(el).fontSize) < 16) out.push(`chữ nhỏ ${el.textContent}`);
          }
          return out;
        });
        expect(bad, s).toEqual([]);
      }
    }
    expect(errors).toEqual([]);
  });
  test('CSP chặn gọi ra ngoài GitHub', async ({ page }) => {
    await page.goto('');
    expect(await page.evaluate(() => fetch('https://api.openai.com/v1/models', { mode: 'no-cors' }).then(() => 'lọt', () => 'chặn'))).toBe('chặn');
  });
});

test.describe('kết nối và sao lưu', () => {
  test('báo đúng nguyên nhân: sai mã, mất mạng', async ({ page, hub }) => {
    await connect(page, 'a', 'sai-ma');
    await expect(page.locator('.state')).toContainText('Mã truy cập sai');
    hub.offline = true;
    await connect(page);
    await expect(page.locator('.state')).toContainText('Mất mạng');
    hub.offline = false;
    await page.getByRole('button', { name: 'Đồng bộ ngay' }).click();
    await ready(page);
    expect(await page.content()).not.toContain('ma-thu');
  });
  test('đổi thêm lúc đang đồng bộ rồi bấm Đồng bộ ngay thì thay đổi mới cũng được gửi', async ({ page, hub }) => {
    await connect(page);
    await ready(page);
    let release = () => {};
    hub.hold = new Promise<void>((ok) => (release = ok));
    const perDay = page.getByLabel('Từ mới mỗi ngày');
    const sending = page.waitForRequest((r) => r.method() === 'PUT');
    await perDay.fill('11');
    await perDay.press('Tab');
    await page.getByRole('button', { name: 'Đồng bộ ngay' }).click();
    await sending;
    await perDay.fill('12');
    await perDay.press('Tab');
    await page.getByRole('button', { name: 'Đồng bộ ngay' }).click();
    release();
    await ready(page);
    expect(hub.json<Record<string, unknown>>('settings.json').newPerDay).toMatchObject({ v: 12 });
  });
  test('sao lưu rồi khôi phục trên máy trống cho dữ liệu giống hệt', async ({ page, hub, browser }) => {
    await connect(page);
    await ready(page);
    await open(page, '#/hom-nay');
    await toAsk(page);
    await page.getByRole('button', { name: 'Lật thẻ' }).click();
    await page.locator('[data-grade="3"]').click();
    await open(page, '#/cai-dat');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Tải bản sao lưu' }).click()]);
    expect(file.suggestedFilename()).toMatch(/^qcenglish-\d{4}-\d{2}-\d{2}\.zip$/);
    const other = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
    await other.goto(page.url());
    await other.getByLabel('Khôi phục từ file ZIP').setInputFiles(await file.path());
    await expect(other.locator('#toast')).toContainText('Đã khôi phục 1 lượt học');
    await other.goto(page.url().replace('cai-dat', 'tu-vung'));
    await expect(other.locator('.wrow')).toHaveCount(60);
    await expect(other.locator('.wrow').first()).toContainText('đang học');
    await other.context().close();
    void hub;
  });
});

test.describe('học từ', () => {
  test('xem trước, hỏi hai chiều, hoàn tác, tải lại không mất lượt', async ({ page, hub }) => {
    await page.clock.install({ time: new Date('2026-12-23T09:00:00+07:00') });
    await connect(page);
    await ready(page);
    await open(page, '#/hom-nay');
    await expect(page.locator('.count')).toHaveText('8 thẻ còn lại');
    await expect(page.locator('.tag')).toHaveText('Từ mới');
    await expect(card(page)).toHaveText('tu1');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Enter');
    await expect(card(page)).toHaveText('tu1');
    await expect(page.locator('.tag')).toHaveText('Nhớ nghĩa');
    await expect(page.locator('.meanings')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(page.locator('.meanings')).toContainText('nghĩa số 1');
    await expect(page.locator('[data-grade="3"]')).toContainText('10 phút');
    await page.keyboard.press('3');
    await expect(page.locator('.count')).toHaveText('7 thẻ còn lại');
    await page.reload();
    await expect(page.locator('.count')).toHaveText('7 thẻ còn lại');
    await page.getByRole('button', { name: 'Hoàn tác' }).click();
    await expect(page.locator('.count')).toHaveText('8 thẻ còn lại');
    await expect(card(page)).toHaveText('tu1');
    await page.getByRole('button', { name: 'Lật thẻ' }).click();
    await page.keyboard.press('3');
    // Chiều Việt–Anh sau 10 phút: gõ sai thì gợi ý Quên.
    await page.clock.fastForward('10:01');
    await open(page, '#/cai-dat');
    await open(page, '#/hom-nay');
    const input = page.getByLabel('Gõ từ tiếng Anh');
    await expect(page.locator('.card')).toContainText('This is _____ here.');
    await input.fill('tu9');
    await input.press('Enter');
    await expect(page.locator('.verdict')).toContainText('tu9');
    await expect(page.locator('.suggest')).toHaveText(/Quên/);
    await page.keyboard.press('1');
    await expect(page.locator('.verdict')).toHaveCount(0);
    await open(page, '#/cai-dat');
    await page.getByRole('button', { name: 'Đồng bộ ngay' }).click();
    await ready(page);
    expect(lines(hub).map((e) => e.k)).toEqual(['rev', 'undo', 'rev', 'rev']);
    expect(lines(hub).at(-1)).toMatchObject({ w: 'tu1-1', g: 1, dir: 'vi' });
  });
  test('học khi mất mạng, có mạng thì gửi đủ; máy thứ hai thấy tiến độ', async ({ page, hub, browser }) => {
    await connect(page, 'may-tinh');
    await ready(page);
    hub.offline = true;
    await open(page, '#/hom-nay');
    await toAsk(page);
    for (let i = 0; i < 4; i++) {
      await toAsk(page);
      await page.getByRole('button', { name: 'Lật thẻ' }).click();
      await page.locator('[data-grade="4"]').click();
    }
    await expect(page.locator('.sync')).toContainText('4 lượt chưa gửi');
    hub.offline = false;
    await page.evaluate(() => dispatchEvent(new Event('online')));
    await expect(page.locator('.sync')).toHaveText('Đã gửi hết');
    expect(lines(hub)).toHaveLength(4);
    const ctx = await browser.newContext({ serviceWorkers: 'block', baseURL: page.url().split('#')[0] });
    await plug(ctx, hub);
    const phone = await ctx.newPage();
    await connect(phone, 'iphone');
    await ready(phone);
    await open(phone, '#/hom-nay');
    await expect(phone.locator('.count')).toHaveText('4 thẻ còn lại');
    await ctx.close();
  });
  test('chuyển thẻ dưới 100 ms khi giảm CPU 4 lần với 5000 từ', async ({ page, hub, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || isMobile, 'chỉ Chromium giảm được tốc độ CPU');
    hub.set('words/oxford.json', JSON.stringify(range(1, 5000).map((i) => word(i))));
    await connect(page);
    await ready(page);
    const cdp = await page.context().newCDPSession(page);
    await open(page, '#/hom-nay');
    await toAsk(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const times: number[] = [];
    for (let i = 0; i < 6; i++) {
      await toAsk(page);
      await page.getByRole('button', { name: 'Lật thẻ' }).click();
      times.push(await page.evaluate(() => new Promise<number>((done) => {
        const t = performance.now();
        new MutationObserver((_, o) => { o.disconnect(); done(performance.now() - t); }).observe(document.querySelector('.stage')!, { childList: true });
        document.querySelector<HTMLButtonElement>('[data-grade="4"]')!.click();
      })));
    }
    console.log('chuyển thẻ (ms):', times.map(Math.round).join(' '));
    expect(Math.max(...times)).toBeLessThan(100);
  });
});

test('từ vựng: tìm, sửa nghĩa, sàng từ đã biết', async ({ page, hub }) => {
  await connect(page);
  await ready(page);
  await open(page, '#/tu-vung');
  await page.getByLabel('Tìm').fill('nghia so 45');
  await expect(page.locator('.wrow')).toHaveCount(1);
  await page.locator('.wrow summary').click();
  await expect(page.getByRole('link', { name: 'Mở Oxford' })).toHaveAttribute('href', 'https://www.oxfordlearnersdictionaries.com/us/definition/english/tu45');
  await page.getByRole('button', { name: 'Sửa nghĩa' }).click();
  await page.getByRole('dialog').getByLabel('danh từ').fill('nghĩa của tôi');
  await page.getByRole('button', { name: 'Lưu nghĩa' }).click();
  await expect(page.locator('.wrow summary')).toContainText('nghĩa của tôi');
  await page.getByLabel('Tìm').fill('');
  await page.getByLabel('Cấp độ').selectOption('B2');
  await expect(page.locator('.wrow')).toHaveCount(20);
  await page.getByRole('link', { name: 'Sàng từ đã biết' }).click();
  await expect(card(page)).toHaveText('tu1');
  await page.keyboard.press('ArrowLeft');
  await expect(card(page)).toHaveText('tu2');
  await page.getByRole('button', { name: 'Chưa biết' }).click();
  await expect(card(page)).toHaveText('tu3');
  await open(page, '#/hom-nay');
  await expect(card(page)).toHaveText('tu2');
  await expect(page.locator('.sync')).toHaveText('Đã gửi hết');
  expect(hub.json('words/edits.json')).toMatchObject({ 'tu1-1': { known: true }, 'tu2-1': { known: false }, 'tu45-1': { vi: [['n', 'nghĩa của tôi']] } });
});

test.describe('phòng thi', () => {
  const sheet = (page: Page) => page.getByRole('button', { name: 'Phiếu trả lời' });
  async function answer(page: Page, q: number, c: string): Promise<void> {
    await expect(page.locator('.split')).toBeVisible();
    if (await sheet(page).isVisible()) await sheet(page).click();
    await page.locator(`[data-q="${q}"] [data-c="${c}"]`).click();
  }
  const other = (c: string) => (c === 'A' ? 'B' : 'A');
  async function submit(page: Page): Promise<void> {
    await page.getByRole('button', { name: 'Nộp bài' }).click();
    await page.getByRole('button', { name: 'Nộp bài' }).click();
  }

  test('nạp đề bằng PDF và đáp án, chỉ hiện các trang của đề, tải lại giữa bài vẫn còn', async ({ page, hub, isMobile }) => {
    await connect(page);
    await ready(page);
    await open(page, '#/phong-thi/nap');
    await page.locator('input[type=file]').setInputFiles([{ name: 'De 1.pdf', mimeType: 'application/pdf', buffer: makePdf([['101. One'], ['102. Two'], ['DAP AN']]) }]);
    await expect(page.locator('.files')).toContainText('De 1.pdf');
    await expect(page.getByLabel('Trang cuối của đề')).toHaveValue('3');
    await page.getByLabel('Trang cuối của đề').fill('2');
    await page.getByLabel('Đáp án').fill('101A 102B 102C 104D');
    await expect(page.locator('.report')).toContainText('Trùng câu 102');
    await expect(page.locator('.report')).toContainText('Thiếu câu 103');
    await page.getByLabel('Đáp án').fill('101A 102B 103C');
    await page.locator('form').getByRole('button', { name: 'Nạp đề' }).click();
    await expect(page.locator('.exam')).toContainText('3 câu, 75 phút');
    await page.getByRole('button', { name: 'Thi cả đề' }).click();
    await expect(page.locator('.pdf-page')).toHaveCount(2);
    await expect(page.locator('.pdf-page canvas').first()).toBeVisible();
    await answer(page, 101, 'A');
    await expect(page.locator('[data-q="101"] [data-c="A"]')).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    if (isMobile) await sheet(page).click();
    await expect(page.locator('[data-q="101"] [data-c="A"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.sync')).toHaveText('Đã gửi hết');
    expect(hub.files.has('exams/de-1/de.pdf')).toBe(true);
    expect(hub.json<Exam>('exams/de-1/exam.json')).toMatchObject({ pages: [1, 2], mins: { L: 0, R: 75 } });
  });

  test('điền đúng hết được trọn điểm, điền sai hết được 0; Listening khóa khi sang Reading', async ({ page, hub }) => {
    const e = putExam(hub);
    const qs = Object.keys(e.key).map(Number);
    await connect(page);
    await ready(page);
    for (const right of [true, false]) {
      await open(page, '#/phong-thi');
      await page.getByRole('button', { name: 'Thi cả đề' }).click();
      const pick = (q: number) => (right ? e.key[q] : other(e.key[q]));
      for (const q of qs.filter((x) => x <= 100)) await answer(page, q, pick(q));
      await answer(page, 101, 'A');
      await expect(page.locator('[data-q="101"] [data-c="A"]')).toHaveAttribute('aria-pressed', 'false');
      await page.getByRole('button', { name: 'Sang Reading' }).click();
      await page.getByRole('button', { name: 'Sang Reading' }).click();
      await expect(page.locator('[data-q="1"]')).toHaveClass(/locked/);
      for (const q of qs.filter((x) => x > 100)) await answer(page, q, pick(q));
      await submit(page);
      await expect(page.locator('.score')).toHaveText(right ? '12/12 câu đúng' : '0/12 câu đúng');
    }
    await expect(page.locator('.miss')).toHaveCount(12);
    await page.getByLabel('Lý do sai câu 101').selectOption('Sai ngữ pháp');
    await open(page, '#/cai-dat');
    await page.getByRole('button', { name: 'Đồng bộ ngay' }).click();
    await ready(page);
    expect(hub.json<Record<string, unknown>>('mistakes.json')['de-thu:101']).toMatchObject({ reason: 'Sai ngữ pháp', bad: 1 });
    await open(page, '#/thong-ke');
    await expect(page.locator('.bars tr').first()).toContainText('50%');
    await expect(page.locator('.bars tr').first()).toContainText('2/4');
    await expect(page.locator('.scroll tbody tr')).toHaveCount(2);
  });

  test('hết giờ tự nộp; câu sai quay lại sau 3 ngày và làm lại được', async ({ page, hub }) => {
    const e = putExam(hub, { script: [{ q: [1], lines: [['M', 'First line.'], ['P', '1'], ['W', 'Second line.']] }] });
    await page.clock.install({ time: new Date('2026-12-23T09:00:00+07:00') });
    await connect(page);
    await ready(page);
    await open(page, '#/phong-thi');
    await page.getByRole('button', { name: 'Thi cả đề' }).click();
    await answer(page, 1, e.key[1]);
    await expect(page.locator('.time')).toHaveText(/^(10:00|09:5\d)$/);
    await page.clock.fastForward('30:01');
    await expect(page.locator('.score')).toHaveText('1/12 câu đúng');
    await open(page, '#/hom-nay');
    await expect(page.locator('.callout')).toHaveCount(0);
    await page.clock.fastForward(3 * 86_400_000);
    await page.reload();
    await expect(page.locator('.callout')).toContainText('11 câu sai đến hạn');
    await page.locator('.callout').click();
    await expect(page.locator('.phase')).toHaveText('Làm lại câu sai');
    await expect(page.locator('.q')).toHaveCount(11);
    await answer(page, 2, e.key[2]);
    await submit(page);
    await expect(page.locator('.score')).toHaveText('1/11 câu đúng');
  });

  test('đề không có MP3 thì đọc lời thoại; có MP3 thì khi thi không có thanh tua', async ({ page, hub }) => {
    putExam(hub, { script: [{ q: [1], lines: [['M', 'First line.'], ['W', 'Second line.']] }] });
    await connect(page);
    await ready(page);
    await open(page, '#/phong-thi');
    await page.getByRole('button', { name: 'Thi cả đề' }).click();
    await page.getByRole('button', { name: 'Bắt đầu nghe' }).click();
    await expect(page.locator('.player')).toHaveText('Đã đọc hết phần nghe.');
    expect(await page.evaluate(() => (window as unknown as { spoken: { text: string }[] }).spoken.map((s) => s.text))).toEqual(['First line.', 'Second line.']);
    putExam(hub, { audio: [{ file: 'p1.mp3', part: 1 }] });
    hub.files.set('exams/de-thu/p1.mp3', Buffer.from('x'));
    await open(page, '#/cai-dat');
    await page.getByRole('button', { name: 'Đồng bộ ngay' }).click();
    await ready(page);
    await open(page, '#/phong-thi');
    await page.getByRole('button', { name: 'Thi cả đề' }).click();
    await page.getByRole('button', { name: 'Thi cả đề' }).click();
    await expect(page.getByRole('button', { name: 'Bắt đầu nghe' })).toBeVisible();
    await expect(page.locator('audio')).toHaveCount(0);
  });
});

test.describe('nghe chép', () => {
  test('đọc câu, đổi tốc độ, so từng từ', async ({ page, hub }) => {
    hub.set('words/oxford.json', JSON.stringify([word(1, 'A1', { ex: 'I booked a room.' })]));
    await connect(page);
    await ready(page);
    await open(page, '#/nghe-chep');
    await page.getByRole('button', { name: 'Rất chậm' }).click();
    await page.getByRole('button', { name: 'Nghe câu' }).click();
    const spoken = await page.evaluate(() => (window as unknown as { spoken: unknown[] }).spoken);
    expect(spoken).toEqual([{ text: 'I booked a room.', rate: 0.6 }]);
    await page.getByLabel('Chép lại những gì bạn nghe').fill('i looked room now');
    await page.keyboard.press('Enter');
    await expect(page.locator('.verdict')).toHaveText('Đúng 2 trên 4 từ');
    await expect(page.locator('.diff .wrong')).toContainText('booked');
    await expect(page.locator('.diff .missing')).toContainText('a');
    await expect(page.locator('.diff .extra')).toContainText('now');
  });
  test.describe('không có giọng', () => {
    test.use({ voice: false });
    test('ẩn mọi nút nghe', async ({ page }) => {
      await connect(page);
      await ready(page);
      await open(page, '#/nghe-chep');
      await expect(page.locator('h1')).toHaveText('Máy này không có giọng tiếng Anh');
      for (const s of ['hom-nay', 'tu-vung/sang']) {
        await open(page, `#/${s}`);
        await expect(card(page)).toBeVisible();
        await expect(page.locator('[data-listen]')).toHaveCount(0);
      }
    });
  });
});

test.describe('mất mạng', () => {
  test.use({ serviceWorkers: 'allow' });
  // Tắt hẳn máy chủ thay vì giả lập mất mạng, vì Firefox và WebKit không giả lập được cho service worker.
  test('mở lại trang khi mất mạng vẫn học được', async ({ page, hub }) => {
    const site = await serveDist();
    await page.goto(site.url);
    await connect(page, 'may-thu', 'ma-thu', site.url);
    await ready(page);
    // WebKit không cho giả lập GitHub khi service worker đã chạy, nên chỉ bật nó sau khi đã có dữ liệu.
    site.worker = true;
    hub.offline = true;
    await page.addInitScript(() => {
      const real = window.fetch;
      window.fetch = (...a) => (String(a[0]).includes('api.github.com') ? Promise.reject(new TypeError('mất mạng')) : real(...a));
    });
    await page.reload();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    await site.close();
    await page.reload();
    for (const s of SCREENS) {
      await open(page, `#/${s}`, site.url);
      await expect(page.locator('.view h1').first()).toBeAttached();
    }
    await open(page, '#/hom-nay', site.url);
    await expect(card(page)).toHaveText('tu1');
    const cached = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat());
    expect(cached.filter((u) => !u.startsWith(new URL(page.url()).origin))).toEqual([]);
  });
});
