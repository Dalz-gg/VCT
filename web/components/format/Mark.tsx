// 「報道」「未定」 marks for the client-side format widgets (same look as <Status>, without importing lib/site).
import type { FactStatus } from '@/lib/types';

const M: Partial<Record<FactStatus, { cls: string; text: string; title: string }>> = {
  reported: { cls: 'rep', text: '報道', title: 'メディアの報道をもとにした情報です(公式発表ではありません)' },
  unverified: { cls: 'tbd', text: '未定', title: '未確定、またはまだ確認できていない情報です' },
};

export function Mark({ s }: { s?: FactStatus | null }) {
  const d = s ? M[s] : undefined;
  return d ? <span className={`status status--${d.cls}`} title={d.title}>{d.text}</span> : null;
}
