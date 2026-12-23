import { createHash } from 'node:crypto';

export interface Reply { status: number; body: Buffer; type: string; headers?: Record<string, string> }

/** Máy chủ GitHub giả: đủ ba API mà trang dùng, có kiểm tra SHA như thật. */
export class FakeGitHub {
  files = new Map<string, Buffer>();
  token = 'ma-thu';
  offline = false;
  puts = 0;
  /** Giữ mọi lần ghi lại cho tới khi lời hứa này xong. */
  hold: Promise<void> | null = null;
  /** Chạy ngay trước khi xử lý một lần ghi, để chen dữ liệu của máy khác vào. */
  beforePut: ((path: string) => void) | null = null;
  expires: string | null = null;

  static sha(b: Buffer): string {
    return createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex');
  }
  set(path: string, text: string): void {
    this.files.set(path, Buffer.from(text));
  }
  text(path: string): string {
    return this.files.get(path)?.toString() ?? '';
  }
  json<T>(path: string): T {
    return JSON.parse(this.text(path)) as T;
  }

  handle(method: string, url: string, auth: string | undefined, accept: string, body: string | null): Reply {
    const json = (status: number, x: unknown): Reply => ({
      status, body: Buffer.from(JSON.stringify(x)), type: 'application/json',
      headers: this.expires ? { 'github-authentication-token-expiration': this.expires } : {},
    });
    if (auth !== `Bearer ${this.token}`) return json(401, { message: 'Bad credentials' });
    const u = new URL(url);
    const m = u.pathname.match(/^\/repos\/chu\/kho(\/.*)$/);
    if (!m) return json(404, { message: 'Not Found' });
    const path = decodeURIComponent(m[1]);
    if (path.startsWith('/git/trees/'))
      return json(200, { truncated: false, tree: [...this.files].map(([p, b]) => ({ path: p, type: 'blob', sha: FakeGitHub.sha(b) })) });
    if (path.startsWith('/git/blobs/')) {
      const hit = [...this.files.values()].find((b) => FakeGitHub.sha(b) === path.slice(11));
      if (!hit) return json(404, { message: 'Not Found' });
      if (!accept.includes('raw')) throw new Error('trang phải xin bản raw');
      return { status: 200, body: hit, type: 'application/octet-stream' };
    }
    const file = path.replace('/contents/', '');
    if (method === 'GET') {
      const b = this.files.get(file);
      return b ? json(200, { sha: FakeGitHub.sha(b) }) : json(404, { message: 'Not Found' });
    }
    this.beforePut?.(file);
    const req = JSON.parse(body ?? '{}') as { content: string; sha?: string };
    const cur = this.files.get(file);
    if (cur && !req.sha) return json(422, { message: '"sha" wasn\'t supplied' });
    if (cur ? FakeGitHub.sha(cur) !== req.sha : req.sha) return json(409, { message: 'does not match' });
    const next = Buffer.from(req.content, 'base64');
    this.files.set(file, next);
    this.puts++;
    return json(cur ? 200 : 201, { content: { sha: FakeGitHub.sha(next) } });
  }

  fetch: typeof fetch = async (input, init) => {
    if (this.offline) throw new TypeError('Failed to fetch');
    const h = new Headers(init?.headers);
    const r = this.handle(init?.method ?? 'GET', String(input), h.get('authorization') ?? undefined, h.get('accept') ?? '', (init?.body as string) ?? null);
    return new Response(new Uint8Array(r.body), { status: r.status, headers: { 'content-type': r.type, ...r.headers } });
  };
}
