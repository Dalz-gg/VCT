'use client';
// 「ランキングに表示する」 switch on /me. A square toggle (submit button with role="switch"); saves right away.
import Link from 'next/link';
import { useActionState } from 'react';
import { saveRankingVisibility, type VisState } from '@/app/me/actions';

export function RankingSwitch({ on, disabled = false }: { on: boolean; disabled?: boolean }) {
  const [state, action, pending] = useActionState<VisState, FormData>(saveRankingVisibility, { ok: true, msg: '', on });
  const cur = state?.on ?? on;
  return (
    <form action={action} className="rk-form">
      <input type="hidden" name="show" value={cur ? '0' : '1'} />
      <div className="rk-row">
        <span className="rk-text" id="rk-label">
          <b>ランキングに表示する</b>
          <span>オンのとき、Discord サーバーでの名前・アイコン・レベル・FP・予想成績が <Link href="/community">コミュニティランキング</Link> に載り、プロフィールページ(実績・プロフィールカードを含む)も公開されます。</span>
        </span>
        <button type="submit" className={`rk-switch${cur ? ' is-on' : ''}`} role="switch" aria-checked={cur} aria-labelledby="rk-label" disabled={disabled || pending}>
          <span className="rk-track" aria-hidden="true"><span className="rk-knob" /></span>
          <span className="rk-state">{pending ? '保存中' : cur ? 'オン' : 'オフ'}</span>
        </button>
      </div>
      {state?.msg ? <p className={state.ok ? 'form-ok' : 'cmt-err'} role="status">{state.msg}</p> : null}
    </form>
  );
}
