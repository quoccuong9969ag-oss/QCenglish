export type Cause = 'offline' | 'badToken' | 'expired' | 'noRepo' | 'denied' | 'rate' | 'conflict' | 'server';

export const CAUSE_TEXT: Record<Cause, string> = {
  offline: 'Mất mạng hoặc không tới được GitHub. Bạn vẫn học được, trang sẽ gửi lại sau.',
  badToken: 'Mã truy cập sai hoặc đã bị thu hồi. Hãy tạo mã mới rồi dán lại.',
  expired: 'Mã truy cập đã hết hạn. Hãy tạo mã mới rồi dán lại.',
  noRepo: 'Mã truy cập không mở được kho dữ liệu. Kiểm tra tên kho và kho đã chọn khi tạo mã.',
  denied: 'Mã truy cập thiếu quyền. Cần quyền Contents: Read and write.',
  rate: 'GitHub tạm giới hạn số lần gọi. Trang sẽ gửi lại sau.',
  conflict: 'Dữ liệu trên GitHub thay đổi liên tục nên chưa gửi được. Trang sẽ gửi lại sau.',
  server: 'GitHub đang lỗi. Trang sẽ gửi lại sau.',
};

export class GitHubError extends Error {
  constructor(readonly cause: Cause, readonly status = 0) {
    super(CAUSE_TEXT[cause]);
  }
}

export interface Conn { repo: string; token: string; branch?: string; expires?: number | null }

export function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const size = 3 * 8192;
  for (let i = 0; i < bytes.length; i += size) parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + size))));
  return parts.join('');
}

const encodePath = (p: string) => p.split('/').map(encodeURIComponent).join('/');

export class GitHub {
  /** Giờ hết hạn của mã, do GitHub trả về trong header. */
  expires: number | null;
  readonly branch: string;
  constructor(private conn: Conn, private http: typeof fetch = (...a) => fetch(...a)) {
    this.expires = conn.expires ?? null;
    this.branch = conn.branch ?? 'main';
  }

  private async call(path: string, init: RequestInit = {}, accept = 'application/vnd.github+json'): Promise<Response> {
    let res: Response;
    try {
      res = await this.http(`https://api.github.com/repos/${this.conn.repo}${path}`, {
        ...init,
        cache: 'no-store',
        headers: { Accept: accept, Authorization: `Bearer ${this.conn.token}`, 'X-GitHub-Api-Version': '2022-11-28' },
      });
    } catch {
      throw new GitHubError('offline');
    }
    const exp = res.headers.get('github-authentication-token-expiration');
    if (exp) {
      const t = Date.parse(exp.replace(' UTC', 'Z').replace(' ', 'T'));
      if (!Number.isNaN(t)) this.expires = t;
    }
    if (res.ok) return res;
    const s = res.status;
    if (s === 401) throw new GitHubError(this.expires && this.expires < Date.now() ? 'expired' : 'badToken', s);
    if (s === 429 || (s === 403 && res.headers.get('x-ratelimit-remaining') === '0')) throw new GitHubError('rate', s);
    if (s === 403) throw new GitHubError('denied', s);
    if (s === 404) throw new GitHubError('noRepo', s);
    if (s === 409 || s === 422) throw new GitHubError('conflict', s);
    throw new GitHubError('server', s);
  }

  /** Mọi file trong kho: đường dẫn và mã SHA. */
  async tree(): Promise<Map<string, string>> {
    const body = (await (await this.call(`/git/trees/${encodeURIComponent(this.branch)}?recursive=1`)).json()) as {
      truncated: boolean;
      tree: { path: string; type: string; sha: string }[];
    };
    if (body.truncated) throw new GitHubError('server');
    return new Map(body.tree.filter((x) => x.type === 'blob').map((x) => [x.path, x.sha]));
  }

  async blob(sha: string): Promise<ArrayBuffer> {
    return (await this.call(`/git/blobs/${sha}`, {}, 'application/vnd.github.raw+json')).arrayBuffer();
  }

  async text(sha: string): Promise<string> {
    return new TextDecoder().decode(await this.blob(sha));
  }

  /** SHA hiện tại của một file, null nếu chưa có. */
  async shaOf(path: string): Promise<string | null> {
    try {
      const res = await this.call(`/contents/${encodePath(path)}?ref=${encodeURIComponent(this.branch)}`, {}, 'application/vnd.github.object+json');
      return ((await res.json()) as { sha: string }).sha;
    } catch (e) {
      if (e instanceof GitHubError && e.status === 404) return null;
      throw e;
    }
  }

  /** Ghi file, trả về SHA mới. `sha` là bản đang thay; sai thì GitHub báo xung đột. */
  async put(path: string, bytes: Uint8Array, sha: string | null, message: string): Promise<string> {
    const res = await this.call(`/contents/${encodePath(path)}`, {
      method: 'PUT',
      body: JSON.stringify({ message, branch: this.branch, content: toBase64(bytes), ...(sha ? { sha } : {}) }),
    });
    return ((await res.json()) as { content: { sha: string } }).content.sha;
  }
}
