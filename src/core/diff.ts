export type DiffOp = { op: 'ok' | 'missing' | 'extra'; word: string; typed?: undefined } | { op: 'wrong'; word: string; typed: string };

export const tokens = (s: string): string[] =>
  s.replace(/[’‘]/g, "'").split(/[\s—–]+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter(Boolean);

// Thiếu hoặc thừa một từ tính 2, sai một từ tính 3: rẻ hơn thiếu cộng thừa, nhưng không đáng để bỏ một từ đúng.
const GAP = 2;
const SWAP = 3;

/** So bài chép với câu gốc theo từng từ, không phân biệt hoa thường và dấu câu. */
export function diffWords(target: string, typed: string): DiffOp[] {
  const a = tokens(target);
  const b = tokens(typed);
  const eq = (i: number, j: number) => a[i].toLowerCase() === b[j].toLowerCase();
  const cost: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length; i >= 0; i--)
    for (let j = b.length; j >= 0; j--) {
      if (i === a.length) cost[i][j] = GAP * (b.length - j);
      else if (j === b.length) cost[i][j] = GAP * (a.length - i);
      else cost[i][j] = eq(i, j) ? cost[i + 1][j + 1] : Math.min(SWAP + cost[i + 1][j + 1], GAP + cost[i + 1][j], GAP + cost[i][j + 1]);
    }
  const out: DiffOp[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && eq(i, j) && cost[i][j] === cost[i + 1][j + 1]) out.push({ op: 'ok', word: a[i++] }), j++;
    else if (i < a.length && j < b.length && cost[i][j] === SWAP + cost[i + 1][j + 1]) out.push({ op: 'wrong', word: a[i++], typed: b[j++] });
    else if (i < a.length && cost[i][j] === GAP + cost[i + 1][j]) out.push({ op: 'missing', word: a[i++] });
    else out.push({ op: 'extra', word: b[j++] });
  }
  return out;
}
