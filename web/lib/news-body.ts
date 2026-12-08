// News body blocks. The body stays a list of strings (jsonb array, data/news JSON, the daily automation);
// a photo is one string of the form  ::image {"src":"…","alt":"…","credit":"…","link":"…"}
//   src    = an uploaded Storage object of the news-images bucket ("<folder>/<file>.jpg")
//            or an X image URL (https://pbs.twimg.com/…, shown as a hotlink, never re-hosted)
//   link   = optional https link under the photo (usually the X post the image comes from)
// Pure (unit-tested in tests/unit.test.ts).

export interface BodyImage {
  src: string;
  alt: string;
  credit: string;
  link: string;
}
export type BodyBlock = { type: 'text'; text: string } | ({ type: 'image' } & BodyImage);

const PREFIX = '::image ';
const STORAGE_RE = /^[a-z0-9][a-z0-9-]{0,100}\/[A-Za-z0-9_.-]+\.(jpe?g|png|webp|gif|avif)$/i;
const X_IMG_RE = /^https:\/\/pbs\.twimg\.com\/[A-Za-z0-9_/.\-?=&%]+$/;
const LINK_RE = /^https:\/\/[^\s"<>]+$/;

const s = (x: unknown) => (typeof x === 'string' ? x.trim() : '');

export const isXImage = (src: string) => X_IMG_RE.test(src);
export const validImageSrc = (src: string) => !src.includes('..') && (STORAGE_RE.test(src) || X_IMG_RE.test(src));

export function parseBlock(p: string): BodyBlock {
  if (typeof p === 'string' && p.startsWith(PREFIX)) {
    try {
      const o = JSON.parse(p.slice(PREFIX.length)) as Record<string, unknown>;
      return { type: 'image', src: s(o.src), alt: s(o.alt), credit: s(o.credit), link: s(o.link) };
    } catch {
      /* not an image block: falls through as text */
    }
  }
  return { type: 'text', text: typeof p === 'string' ? p : '' };
}

export const isImageBlock = (p: string) => parseBlock(p).type === 'image';

export function imageBlock(img: Partial<BodyImage>): string {
  const o: Record<string, string> = { src: s(img.src) };
  for (const k of ['alt', 'credit', 'link'] as const) if (s(img[k])) o[k] = s(img[k]);
  return PREFIX + JSON.stringify(o);
}

/** Validates an image block; returns the normalised string or an error message. */
export function checkImageBlock(p: string): { ok: true; value: string } | { ok: false; error: string } {
  const b = parseBlock(p);
  if (b.type !== 'image') return { ok: true, value: p };
  if (!b.src) return { ok: false, error: '本文の写真：画像が入っていません(アップロードするか、X の画像 URL を入れてください)。' };
  if (!validImageSrc(b.src)) return { ok: false, error: `本文の写真：画像の URL が正しくありません(X の画像は https://pbs.twimg.com/… の形)：${b.src}` };
  if (b.link && !LINK_RE.test(b.link)) return { ok: false, error: `本文の写真：リンクは https:// から始めてください：${b.link}` };
  return { ok: true, value: imageBlock({ ...b, alt: b.alt.slice(0, 200), credit: b.credit.slice(0, 100) }) };
}

/** The text paragraphs only (for counts, previews, feeds). */
export const textOnly = (body: string[]) => body.filter((p) => !isImageBlock(p));
