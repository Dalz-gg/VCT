// Per-page context: collects sources, fact statuses, open questions and image credits while the page
// body is built, so the 「出典・確認状況」/「画像クレジット」 drawers at the bottom can list them
// (same as newPage() in scripts/build.mjs). Build the body first, then pass ctx to <SiteShell>.
import type { SiteData } from './data/site';
import { arr, assetSrc, srcUrl, str } from './site';
import type { Fact, FactStatus, ImageCredit, Source } from './types';

export type CreditEntry = ImageCredit | string | (ImageCredit & { x: true });

export class PageCtx {
  readonly path: string;
  readonly site: SiteData;
  sources: { url: string; title: string }[] = [];
  checks: { label: string; status: FactStatus | string }[] = [];
  openQ: string[] = [];
  credits: CreditEntry[] = [];
  asOf = '';
  private srcSeen = new Set<string>();
  private creditSeen = new Set<string>();

  constructor(path: string, site: SiteData) {
    this.path = path;
    this.site = site;
  }

  src(list: Source[] | null | undefined) {
    for (const s of arr<Source>(list)) {
      const u = srcUrl(s);
      if (!u || this.srcSeen.has(u)) continue;
      this.srcSeen.add(u);
      this.sources.push({ url: u, title: typeof s === 'object' && str(s.title) ? str(s.title) : '' });
    }
  }

  /** Registers a fact (sources + status for the drawer) and returns its status for the body mark. */
  fact(label: string, f: Partial<Fact> | null | undefined): FactStatus | undefined {
    if (!f) return undefined;
    this.src(f.sources);
    if (f.status) this.checks.push({ label, status: f.status });
    return f.status;
  }

  credit(c: CreditEntry | null | undefined) {
    if (!c) return;
    const k = typeof c === 'string' ? c : c.file || c.source_url || JSON.stringify(c);
    if (this.creditSeen.has(k)) return;
    this.creditSeen.add(k);
    this.credits.push(c);
  }

  /** Site-wide photo from data/credits.json (registers its credit). */
  siteImg(id: string): { src: string; alt: string } | null {
    const c = arr<ImageCredit>(this.site.credits.images).find((x) => x.id === id);
    const src = c ? assetSrc(c.file) : null;
    if (!c || !src) return null;
    this.credit(c);
    return { src, alt: c.title || '' };
  }
}
