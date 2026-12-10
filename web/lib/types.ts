// Types for the site data. They mirror the JSON files in data/ (the static site's source of truth)
// and are what lib/data/* returns. When the data moves to Supabase, the `teams.data` jsonb column
// keeps the whole Team object and `news` columns map 1:1 to NewsItem (see content/BACKEND.md).

/** Fact status. Only `reported` / `unverified` are shown in the page body (confirmed is the default). */
export type FactStatus = 'confirmed' | 'reported' | 'unverified';

/** A source is either a bare URL or {title, url}. */
export type Source = string | { title?: string; url: string };

/** A sourced text field (team history, base, japan.json path steps, ...). */
export interface Fact {
  text: string;
  status?: FactStatus;
  sources?: Source[];
  /** true = written by an agent, not yet reviewed by the operator */
  draft?: boolean;
}

export interface ImageCredit {
  id?: string;
  file?: string | null;
  title?: string;
  description?: string;
  source_url?: string | null;
  author?: string;
  license?: string;
  license_url?: string | null;
  modified?: string;
  provided_by_owner?: boolean;
  /** 'graphic' = artwork / announcement graphic → credited as 「画像：」 instead of 「写真：」 */
  kind?: 'photo' | 'graphic';
  pages?: string[];
}

// ------------------------------------------------------------------ teams (data/teams/*.json)
export interface Player {
  ign: string;
  name?: string;
  country?: string;
  role?: string;
  photo?: string | null;
  note?: string;
}
export interface StaffMember {
  ign?: string;
  name?: string;
  role?: string;
}
export interface Roster {
  as_of?: string;
  status?: FactStatus;
  sources?: Source[];
  note?: string;
  players?: Player[];
  staff?: StaffMember[];
}
export interface FeaturedPlayer {
  ign: string;
  why?: string;
  draft?: boolean;
}
export type RosterStatus = 'announced' | 'partial' | 'unannounced' | 'disbanded';

export interface Team {
  slug: string;
  name: string;
  name_kana?: string;
  short?: string;
  region?: string;
  /** true = activity paused / disbanded: no team page, shown as a flat (non-link) card */
  inactive?: boolean;
  tier?: string;
  country?: string;
  team_color?: string;
  base?: Fact | string;
  partner?: Fact | string;
  path_2027?: Fact | string;
  history?: Fact | string;
  achievements?: (Fact | string)[];
  roster?: Roster;
  roster_status?: RosterStatus;
  featured_players?: FeaturedPlayer[];
  playstyle?: Fact | string;
  highlights_2027?: Fact | string;
  beginner_tip?: Fact | string;
  links?: Record<string, string | null>;
  images?: { logo?: string | null; hero?: string | null };
  image_credits?: ImageCredit[];
  open_questions?: string[];
  researched_at?: string;
  /** Team page made for one tournament (not in the team lists): its back link goes to that tournament. */
  event?: { href: string; label: string };
}

/** A team reference that may not have its own JSON yet (placeholder card). */
export interface TeamLike {
  slug: string;
  name: string;
  short?: string;
  team_color?: string;
  country?: string;
  images?: Team['images'];
}

// ------------------------------------------------------------------ data/pacific-partners.json
export interface PacificPartners {
  as_of?: string;
  teams: { name: string; slug: string; team_color?: string }[];
  status?: FactStatus;
  sources?: Source[];
  notes?: string;
}

// ------------------------------------------------------------------ news (data/news/*.json)
export const NEWS_CATS = ['公式発表', '移籍・ロスター', '大会・日程', '結果', '日本', 'その他'] as const;
export type NewsCategory = (typeof NEWS_CATS)[number];

export interface XImage {
  src: string;
  post: string;
  account?: string;
  alt?: string;
}
export interface NewsItem {
  /** `<date>-<slug>`, also the URL: /news/<id> */
  id: string;
  /** YYYY-MM-DD ('' when unknown) */
  date: string;
  title: string;
  category: NewsCategory;
  regions: string[];
  /** team slugs */
  teams: string[];
  summary: string;
  /** paragraphs */
  body: string[];
  status?: FactStatus;
  sources?: Source[];
  /** official X post URLs (max 2 are embedded) */
  x_posts?: string[];
  /** operator photo under assets/ */
  image?: string | null;
  /** operator photo in Supabase Storage (bucket news-images), absolute public URL */
  image_url?: string | null;
  image_alt?: string;
  image_credit?: ImageCredit | string | null;
  /** image of an X post, shown directly from pbs.twimg.com */
  x_image?: XImage | null;
}

// ------------------------------------------------------------------ data/x-posts.json
export interface XPostCache {
  id: string;
  account?: string;
  name?: string;
  date?: string;
  text?: string;
  fetched_at?: string;
  deleted?: boolean;
}

// ------------------------------------------------------------------ data/japan.json
export interface JapanPathStep extends Fact {
  step: string;
  dates?: string;
}
export interface JapanInvitedTeam {
  name: string;
  slug?: string;
  reason?: string;
  status?: FactStatus;
  sources?: Source[];
}
export interface JapanTeamEntry {
  name?: string;
  slug?: string;
  roster_status?: RosterStatus;
  note?: string;
  status?: FactStatus;
  sources?: Source[];
}
export interface Japan {
  as_of?: string;
  summary?: Fact;
  path?: JapanPathStep[];
  slots?: Fact;
  invited_teams?: JapanInvitedTeam[];
  teams?: JapanTeamEntry[];
  vcj_history?: { year: number; text: string; winners?: string; sources?: Source[] }[];
  open_questions?: string[];
}

// ------------------------------------------------------------------ data/japan-history.json
export type HistoryCategory = '国内リーグ' | 'チーム・移籍' | '国際大会' | 'VCT Pacific' | '開催・イベント' | '制度';
export interface HistoryEvent {
  /** YYYY-MM or YYYY-MM-DD */
  date: string;
  year?: number;
  category: HistoryCategory | string;
  title: string;
  text: string;
  teams?: string[];
  highlight?: boolean;
  status?: FactStatus;
  sources?: Source[];
}
export interface JapanHistory {
  as_of?: string;
  title?: string;
  note?: string;
  stats?: { value: number; label: string; unit?: string; sub?: string }[];
  eras?: { year: number; label: string; summary?: string }[];
  events: HistoryEvent[];
  open_questions?: string[];
}

// ------------------------------------------------------------------ data/format.json
export type FlowKind = 'online' | 'lan' | 'intl';
export interface FormatStep {
  event: string;
  kind: FlowKind;
  city: string;
  dates: string;
  status?: FactStatus;
  img?: string;
}
export interface PacificVenue {
  event: string;
  city: string;
  city_jp: string;
  img: string;
  month: string;
  dates: string;
  status?: FactStatus;
}
export interface FormatEvent {
  key: string;
  en: string;
  jp: string;
  line: string;
  num: string;
  unit: string;
  format: string;
  who: string;
  who_status?: FactStatus;
  next: string;
}
export interface Format {
  as_of?: string;
  note?: string;
  sources?: Source[];
  date_sources?: Source[];
  headline?: string;
  numbers?: {
    cycles?: number;
    kickoff_teams?: number;
    partners_per_region?: number;
    partners_total?: number;
    partners_2026?: number;
    open_regions?: number;
  };
  changes?: { en: string; title: string; line: string; detail?: string }[];
  flow?: { key: string; en: string; jp: string; kind: FlowKind }[];
  cycles?: { n: number; en: string; line: string; steps: FormatStep[] }[];
  pacific_venues?: PacificVenue[];
  date_notes?: string[];
  events?: FormatEvent[];
  rules?: {
    partner_path?: string[];
    partner_else?: string;
    open_path?: string[];
    goal?: string[];
    roster_keep?: number;
    roster_size?: number;
    roster_line?: string;
    stipends?: { label: string; amount: number }[];
    stipend_line?: string;
    regions?: { region: string; text: string; segments?: { label: string; n: number; kind: string }[] }[];
  };
  /** [label, 2026, 2027] */
  compare?: [string, string, string][];
  glossary?: { term: string; en?: string; def: string; status?: FactStatus }[];
  /** link = [static-site path, label], e.g. ["japan/index.html", "日本予選"] */
  faq?: { q: string; a: string; status?: FactStatus; link?: [string, string] }[];
  open_questions?: string[];
  points_sources?: Source[];
  season_map?: { date_note?: string; stages: SeasonStage[] };
  points?: FormatPoints;
}

export type SeasonTier = 'open' | 'regional' | 'global' | 'champions';
export interface SeasonNode {
  id: string;
  tier: SeasonTier;
  en: string;
  name: string;
  sub?: string;
  /** official start (YYYY-MM-DD, JST) and end (when known) */
  start: string;
  end?: string;
  when?: string;
  /** shown instead of the start date in the detail panel (e.g. an approximate period) */
  date_text?: string;
  city?: string;
  /** Pacific dates and their status */
  pac?: string;
  pac_status?: FactStatus;
  img?: string;
  status?: FactStatus;
  teams?: string;
  format?: string;
  next?: string;
  /** keys into points.table */
  pts?: string[];
}
export interface SeasonStage {
  key: string;
  en: string;
  jp: string;
  /** labels on the regional → global connector */
  advance?: string[];
  nodes: SeasonNode[];
}
export interface PointsRow {
  key: string;
  name: string;
  en: string;
  tier: SeasonTier;
  /** 1st, 2nd, … */
  p: number[];
  low?: string;
}
export interface FormatPoints {
  status?: FactStatus;
  lead?: string;
  rules?: { en: string; title: string; text: string; status?: FactStatus }[];
  table?: PointsRow[];
  table_note?: string;
  example?: { stage: string; items: { label: string; pts: number }[]; note?: string };
}

// ------------------------------------------------------------------ data/credits.json
export interface Credits {
  note?: string;
  images: ImageCredit[];
}
