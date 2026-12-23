import { DATA_REPO } from '../app';
import type { Render } from '../main';
import { exportZip, importZip } from '../store/backup';
import { button, date, field, fill, h, toast } from '../ui';

export const render: Render = (app, root) => {
  const repo = h('input', { type: 'text', value: app.conn?.repo ?? DATA_REPO, autocapitalize: 'none', spellcheck: 'false' });
  const token = h('input', { type: 'password', autocomplete: 'off', placeholder: app.conn ? 'Đã lưu. Dán mã mới để thay' : 'github_pat_…' });
  const device = h('input', { type: 'text', value: app.device, autocapitalize: 'none', maxlength: 30 });
  const state = h('p', { class: 'state', role: 'status' });
  const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  const disconnect = button('Ngắt kết nối', async () => {
    await app.connect(null, app.device);
    token.placeholder = 'github_pat_…';
    drawState();
  });
  function drawState(): void {
    const s = app.sync;
    disconnect.hidden = !app.conn;
    syncBtn.hidden = !app.conn;
    const exp = app.conn?.expires ? ` Mã hết hạn ngày ${date(app.conn.expires)}.` : '';
    const pending = s.pending ? ` Còn ${s.pending} lượt chưa gửi.` : '';
    state.className = `state ${s.state === 'error' ? 'error' : ''}`;
    fill(state, !app.conn ? `Chưa kết nối. Dữ liệu chỉ nằm trên máy này.${pending}` : s.state === 'busy' ? 'Đang đồng bộ…' : s.state === 'error' ? s.text + pending : `Đã kết nối.${pending || ' Mọi lượt đã gửi.'}${exp}`);
  }
  const syncBtn = button('Đồng bộ ngay', () => void app.syncNow());

  async function connect(e: Event): Promise<void> {
    e.preventDefault();
    const name = slug(device.value);
    const key = token.value.trim() || app.conn?.token;
    const r = repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    if (!name) return toast('Cần đặt tên thiết bị, ví dụ: may-tinh.');
    if (!key) return toast('Cần dán mã truy cập.');
    if (!/^[\w.-]+\/[\w.-]+$/.test(r)) return toast('Tên kho phải có dạng chủ-kho/tên-kho.');
    device.value = name;
    const same = key === app.conn?.token && r === app.conn.repo;
    await app.connect({ repo: r, token: key, expires: same ? app.conn!.expires : null }, name);
    token.value = '';
    token.placeholder = 'Đã lưu. Dán mã mới để thay';
    await app.syncNow();
  }

  const perDay = h('input', { type: 'number', min: 0, max: 100, inputmode: 'numeric', value: String(app.settings.newPerDay), onchange: async () => {
    const n = Math.round(Number(perDay.value));
    if (perDay.value === '' || !(n >= 0 && n <= 100)) {
      perDay.value = String(app.settings.newPerDay);
      return toast('Số từ mới phải từ 0 đến 100.');
    }
    await app.setSetting('newPerDay', n);
    toast(`Đã lưu: ${n} từ mới mỗi ngày.`);
  } });

  const save = button('Tải bản sao lưu', async () => {
    const url = URL.createObjectURL(new Blob([(await exportZip(app.db)) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
    const d = new Date();
    h('a', { href: url, download: `qcenglish-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.zip` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  });
  const file = h('input', { type: 'file', accept: '.zip,application/zip', onchange: async () => {
    const f = file.files?.[0];
    if (!f) return;
    try {
      const n = await importZip(app.db, new Uint8Array(await f.arrayBuffer()));
      await app.reload();
      app.newSession();
      toast(`Đã khôi phục ${n.events} lượt học và ${n.files} file.`);
      void app.syncNow();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Không đọc được file này.');
    }
    file.value = '';
  } });

  fill(root, h('h1', null, 'Cài đặt'),
    h('section', null, h('h2', null, 'Kho dữ liệu'), state,
      h('form', { onsubmit: (e: Event) => void connect(e) },
        field('Mã truy cập GitHub', token, ['Tạo mã loại fine-grained tại ', h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener noreferrer' }, 'trang của GitHub'), ', chỉ chọn kho dữ liệu, quyền Contents: Read and write. Mã chỉ lưu trong trình duyệt này.']),
        field('Kho dữ liệu', repo),
        field('Tên thiết bị', device, 'Mỗi thiết bị một tên riêng, ví dụ may-tinh, iphone.'),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'submit' }, 'Lưu và kiểm tra'), syncBtn, disconnect))),
    h('section', null, h('h2', null, 'Nhịp học'), field('Số từ mới mỗi ngày', perDay, '8 từ mất khoảng 15 phút mỗi ngày, tính cả ôn.')),
    h('section', null, h('h2', null, 'Sao lưu'), h('p', { class: 'hint' }, 'File ZIP có kho từ, lịch học, bài thi và các đề đã mở trên máy này, không có mã truy cập. Khôi phục sẽ gộp vào dữ liệu đang có.'),
      h('div', { class: 'row' }, save), field('Khôi phục từ file ZIP', file)),
    h('p', { class: 'hint' }, `Phiên bản ${__VERSION__}`));
  drawState();
  app.addEventListener('sync', drawState);
  return { leave: () => app.removeEventListener('sync', drawState) };
};
