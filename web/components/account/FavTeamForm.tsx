'use client';
import { useActionState } from 'react';
import { saveFavTeam, type FavState } from '@/app/me/actions';

export function FavTeamForm({ teams, current, disabled = false }: { teams: { slug: string; name: string; group: string }[]; current: string | null; disabled?: boolean }) {
  const [state, action, pending] = useActionState<FavState, FormData>(saveFavTeam, null);
  const groups = [...new Set(teams.map((t) => t.group))];
  return (
    <form action={action} className="fav-form">
      <label className="sr-only" htmlFor="fav-team">推しチーム</label>
      <div className="fav-row">
        <select id="fav-team" name="team" className="field" defaultValue={current || ''} disabled={disabled}>
          <option value="">選ばない</option>
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {teams.filter((t) => t.group === g).map((t) => (
                <option key={t.slug} value={t.slug}>{t.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="submit" className="btn btn--sm btn--solid" disabled={pending || disabled}>
          {pending ? '保存中…' : '保存する'}
        </button>
      </div>
      {state ? <p className={state.ok ? 'form-ok' : 'cmt-err'} role="status">{state.msg}</p> : null}
    </form>
  );
}
