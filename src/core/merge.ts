/** Gộp hai bản của một file dùng chung theo từng mục, giữ mục có `at` mới hơn. */
export type Stamped = Record<string, { at: number }>;

export function mergeMaps<T extends Stamped>(a: T, b: T): T {
  const out: Stamped = {};
  for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    const x = a[k];
    const y = b[k];
    if (!x || !y) out[k] = x ?? y;
    else if (x.at !== y.at) out[k] = x.at > y.at ? x : y;
    // Trùng giờ: chọn cố định theo nội dung để mọi máy ra cùng kết quả.
    else out[k] = JSON.stringify(x) >= JSON.stringify(y) ? x : y;
  }
  return out as T;
}
