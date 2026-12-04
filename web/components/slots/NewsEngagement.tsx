// P0 step 2 slot: likes + comments under a news article (Supabase, Turnstile).
// Renders nothing for now. Placed after the article body (before the official X posts / pager).
// Must fall back to a 「準備中」 state when NEXT_PUBLIC_SUPABASE_URL etc. are not set.
export function NewsEngagement({ newsId }: { newsId: string }) {
  void newsId;
  return null;
}
