type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown>;

/** Tạo phần tử. `onclick` và tương tự là hàm; `class`, `aria-*`, `data-*` là thuộc tính. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') (el as unknown as Props)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  add(el, children);
  return el;
}

export function add(el: Element, children: Child[]): void {
  for (const c of children) {
    if (Array.isArray(c)) add(el, c);
    else if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  }
}

export function fill(el: Element, ...children: Child[]): void {
  el.replaceChildren();
  add(el, children);
}

export const button = (label: Child, onclick: (e: Event) => unknown, cls = '', props: Props = {}): HTMLButtonElement =>
  h('button', { type: 'button', class: `btn ${cls}`.trim(), onclick, ...props }, label);

let toastTimer = 0;
/** Thông báo ngắn. Gọi với chuỗi rỗng để ẩn. */
export function toast(text: string): void {
  const el = document.getElementById('toast')!;
  clearTimeout(toastTimer);
  el.textContent = text;
  el.classList.toggle('show', text !== '');
  toastTimer = window.setTimeout(() => el.classList.remove('show'), 4000);
}

let fieldNo = 0;
export function field(label: string, control: HTMLElement, hint?: Child): HTMLElement {
  const id = (control.id ||= `f${++fieldNo}`);
  if (hint) control.setAttribute('aria-describedby', `${id}-hint`);
  return h('div', { class: 'field' }, h('label', { class: 'label', for: id }, label), control, hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null);
}

/** Nhóm nút chọn một. */
export function segmented<T extends string | number>(label: string, options: [T, string][], value: T, onpick: (v: T) => void): HTMLElement {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const draw = (v: T) =>
    fill(box, options.map(([o, text]) => h('button', { type: 'button', 'aria-pressed': o === v ? 'true' : 'false', onclick: () => {
      draw(o);
      (box.children[options.findIndex((x) => x[0] === o)] as HTMLElement).focus();
      onpick(o);
    } }, text)));
  draw(value);
  return box;
}

const two = (n: number) => String(n).padStart(2, '0');
export function countdown(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const hh = Math.floor(s / 3600);
  return `${hh ? `${hh}:` : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
export function interval(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m} phút`;
  if (m < 1440) return `${Math.round(m / 60)} giờ`;
  const d = Math.round(m / 1440);
  return d < 60 ? `${d} ngày` : d < 360 ? `${Math.round(d / 30)} tháng` : '1 năm';
}
export const date = (t: number): string => {
  const d = new Date(t);
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`;
};
export const time = (t: number): string => `${two(new Date(t).getHours())}:${two(new Date(t).getMinutes())}`;
export const percent = (a: number, b: number): string => (b ? `${Math.round((a / b) * 100)}%` : '–');
