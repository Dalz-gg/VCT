// NG words for comments. Small, conservative default list — the operator can extend it here, or without a
// deploy-time code change via the NG_WORDS env var (comma-separated). Matching is done on a normalised
// form (NFKC, lower-case, whitespace / most symbols removed), so 「死 ね」「ｼﾈ」「F.U.C.K」 also match.
// Keep entries specific: a short hiragana word would also hit innocent sentences (e.g. 「しね」 in 「推しねー」).

export const DEFAULT_NG_WORDS: string[] = [
  // threats / attacks
  '死ね', '氏ね', '殺すぞ', 'ころすぞ', '殺してやる', '消えろカス', 'ゴミクズ',
  // slurs
  'ガイジ', '池沼', 'キチガイ', 'きちがい', '基地外', 'チョン', 'ニガー', 'nigger', 'nigga', 'retard',
  // sexual
  'セックス', 'ちんぽ', 'まんこ',
  // spam / scams
  '即金', '出会い系', 'ライン追加', 'line追加', '副業で月',
  // english
  'fuck', 'killyourself',
];

/** NFKC + lower-case + drop whitespace and punctuation (keeps letters, digits, kana, kanji). */
export function normalizeForMatch(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s　]+/g, '')
    .replace(/[!-/:-@[-`{-~、。・「」『』（）【】〔〕［］｛｝〈〉《》“”‘’…‥ー－―~〜＊※☆★♪♡❤]+/g, '');
}

export function ngWordList(extra: string | undefined = process.env.NG_WORDS): string[] {
  const more = (extra || '').split(',').map((w) => w.trim()).filter(Boolean);
  return [...DEFAULT_NG_WORDS, ...more];
}

/** The first NG word found in `text` (or null). */
export function findNgWord(text: string, words: string[] = ngWordList()): string | null {
  const t = normalizeForMatch(text);
  for (const w of words) {
    const n = normalizeForMatch(w);
    if (n && t.includes(n)) return w;
  }
  return null;
}
