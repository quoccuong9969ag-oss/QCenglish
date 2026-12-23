/** Đổi phiên âm ARPABET của CMU sang IPA giọng Mỹ. */
const V: Record<string, string> = { AA: 'ɑ', AE: 'æ', AH: 'ʌ', AO: 'ɔ', AW: 'aʊ', AY: 'aɪ', EH: 'ɛ', ER: 'ɜr', EY: 'eɪ', IH: 'ɪ', IY: 'i', OW: 'oʊ', OY: 'ɔɪ', UH: 'ʊ', UW: 'u' };
const C: Record<string, string> = { B: 'b', CH: 'tʃ', D: 'd', DH: 'ð', F: 'f', G: 'ɡ', HH: 'h', JH: 'dʒ', K: 'k', L: 'l', M: 'm', N: 'n', NG: 'ŋ', P: 'p', R: 'r', S: 's', SH: 'ʃ', T: 't', TH: 'θ', V: 'v', W: 'w', Y: 'j', Z: 'z', ZH: 'ʒ' };
const TWO = new Set('B L,B R,D R,F L,F R,G L,G R,K L,K R,K W,P L,P R,S K,S L,S M,S N,S P,S T,S W,T R,T W,TH R,SH R,D W,G W,HH Y,K Y,P Y,B Y,M Y,F Y,V Y'.split(','));
const THREE = new Set('S T R,S P R,S P L,S K R,S K W,S P Y,S K Y'.split(','));

export function toIpa(arpabet: string): string {
  const p = arpabet.split(' ');
  const isV = (x: string) => /\d$/.test(x);
  const vowels = p.flatMap((x, i) => (isV(x) ? [i] : []));
  const mark = new Map<number, string>();
  for (const [k, i] of vowels.entries()) {
    const stress = p[i].at(-1);
    if (stress === '0' || vowels.length === 1) continue;
    // Từ điển thường không ghi trọng âm phụ ngay cạnh trọng âm chính.
    if (stress === '2' && [k - 1, k + 1].some((j) => p[vowels[j]]?.endsWith('1'))) continue;
    // CMU hay ghi trọng âm phụ cho đuôi -y (ability), từ điển thì không.
    if (p[i] === 'IY2' && i === p.length - 1) continue;
    // Phụ âm đầu âm tiết dài nhất mà tiếng Anh cho phép.
    const from = k ? vowels[k - 1] + 1 : 0;
    let at = i;
    if (k === 0) at = 0;
    else
      for (const n of [3, 2, 1]) {
        const on = p.slice(i - n, i).join(' ');
        if (i - n >= from && (n === 1 ? on !== 'NG' : (n === 2 ? TWO : THREE).has(on))) {
          at = i - n;
          break;
        }
      }
    mark.set(at, stress === '1' ? 'ˈ' : 'ˌ');
  }
  return p.map((x, i) => {
    const base = x.replace(/\d/, '');
    const s = isV(x) ? (x === 'AH0' ? 'ə' : x === 'ER0' ? 'ər' : V[base]) : C[base];
    if (!s) throw new Error(`Âm lạ: ${x}`);
    return (mark.get(i) ?? '') + s;
    // r nối sang âm tiết có trọng âm: around là əˈraʊnd, không phải ərˈaʊnd.
  }).join('').replace(/ər([ˈˌ])(?=[ɑæʌɔaɛɜeɪioʊu])/g, 'ə$1r');
}

export function lookup(dict: Record<string, string>, phrase: string): string {
  const parts = phrase.split(',')[0].trim().toLowerCase().split(/[\s-]+/).map((w) => dict[w] ?? dict[w.replace(/[.']/g, '')]);
  return parts.every(Boolean) ? `/${parts.map((x) => toIpa(x)).join(' ')}/` : '';
}
