// Dev-only sample data for the engagement section (screenshots / UI work without Supabase).
// Enabled only when NODE_ENV !== 'production' AND DEV_ENGAGEMENT_FIXTURE=1.
import type { EngagementData } from './types';

export const engagementFixture = () => process.env.NODE_ENV !== 'production' && process.env.DEV_ENGAGEMENT_FIXTURE === '1';

export function fixtureData(): EngagementData {
  const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
  return {
    configured: true,
    canWrite: true,
    fixture: true,
    likeCount: 42,
    liked: false,
    me: null,
    turnstileSiteKey: null,
    myGoods: ['00000000-0000-4000-8000-000000000002'],
    comments: [
      { id: '00000000-0000-4000-8000-000000000001', parent_id: null, member: true, name: 'ゼタ推しのたろう', avatar: null, body: 'オープン予選、日本からどこが勝ち上がるか楽しみ！\n去年より枠が増えたのは大きいですね。', good: 12, created_at: ago(35) },
      { id: '00000000-0000-4000-8000-000000000003', parent_id: '00000000-0000-4000-8000-000000000001', member: false, name: '名無しのファン', avatar: null, body: 'わかる。Kickoff の12チーム枠のうち4つがオープン予選なのは熱い。', good: 3, created_at: ago(20) },
      { id: '00000000-0000-4000-8000-000000000002', parent_id: null, member: false, name: 'はじめて見た人', avatar: null, body: 'アセンダント以上って条件、思ったより厳しくないんですね。', good: 5, created_at: ago(60 * 5) },
      { id: '00000000-0000-4000-8000-000000000004', parent_id: null, member: true, name: 'VCT大好き', avatar: null, body: '日程が出たらまたまとめてほしいです 🙏', good: 0, created_at: ago(60 * 26) },
    ],
  };
}
