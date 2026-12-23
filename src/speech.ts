/** Đọc bằng giọng tiếng Anh có sẵn của trình duyệt. Không có giọng thì mọi nút nghe được ẩn. */
let voices: SpeechSynthesisVoice[] = [];
const listeners = new Set<() => void>();
const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis;

function refresh(): void {
  const all = synth?.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang)) ?? [];
  const us = all.filter((v) => /^en[-_]US/i.test(v.lang));
  const next = us.length ? us : all;
  const changed = next.length !== voices.length;
  voices = next;
  if (changed) for (const f of listeners) f();
}
refresh();
synth?.addEventListener?.('voiceschanged', refresh);

export const canSpeak = (): boolean => voices.length > 0;
export function onVoices(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

const FEMALE = /samantha|zira|aria|jenny|ava|allison|susan|joanna|michelle|female|google us english/i;
const MALE = /david|guy|alex|fred|mark|aaron|tom|evan|nathan|andrew|brian|\bmale/i;

let turn = 0;
export function stopSpeaking(): void {
  turn++;
  synth?.cancel();
}

/** Trả về true khi đọc xong, false khi bị dừng giữa chừng hoặc lỗi. */
export async function speak(text: string, rate = 1, who: 'W' | 'M' | 'N' = 'N'): Promise<boolean> {
  if (!synth || !voices.length) return false;
  stopSpeaking();
  const mine = turn;
  const best = voices.find((v) => v.default) ?? voices[0];
  const voice = who === 'W' ? (voices.find((v) => FEMALE.test(v.name)) ?? best) : who === 'M' ? (voices.find((v) => MALE.test(v.name)) ?? best) : best;
  const matched = who === 'N' || (who === 'W' ? FEMALE : MALE).test(voice.name);
  // Chia câu ngắn vì Chrome tự ngắt đoạn đọc dài hơn khoảng 15 giây.
  for (const part of text.match(/[^.!?]+[.!?”"']*\s*/g) ?? [text]) {
    const ok = await new Promise<boolean>((done) => {
      const u = new SpeechSynthesisUtterance(part.trim());
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = rate;
      u.pitch = matched ? 1 : who === 'W' ? 1.2 : 0.8;
      u.onend = () => done(true);
      u.onerror = () => done(false);
      synth.speak(u);
    });
    if (!ok || mine !== turn) return false;
  }
  return true;
}
