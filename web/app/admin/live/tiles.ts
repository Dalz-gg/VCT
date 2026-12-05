import type { AdminTile } from '@/components/admin/AdminFrame';
import type { LiveCounts } from '@/lib/admin/live-data';

export const liveTiles = (c: LiveCounts): AdminTile[] => [
  ['LIVE 中', c.live, '/admin/live#active', c.live > 0],
  ['今日の試合', c.today, '/admin/live#active', false],
  ['結果待ち', c.late, '/admin/live#active', c.late > 0],
  ['大会', c.tournaments, '/admin/live#tournaments', false],
];
