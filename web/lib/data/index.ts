// Data layer. Every page reads data only through these functions.
// Today they read the JSON in web/data (synced from ../data at build time).
// P1: swap the bodies to Supabase queries (teams.data jsonb, news rows) — keep the signatures.
export { getTeams, getTeam, getFileTeam, getPacificPartners } from './teams';
export { getNews, getNewsItem, getXPostCache } from './news';
export { getJapan, getJapanHistory } from './japan';
export { getFormat, getCredits } from './format';
export { getTournamentExtra, type TournamentExtra, type TournamentTeam } from './tournaments';
export { getSiteData, type SiteData } from './site';
export { getHomeTop, getSiteSettings, type HomeTopState } from './settings';
