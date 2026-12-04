'use client';
import { useState } from 'react';
import { loginWithDiscord } from '@/lib/supabase/login';
import { IconDiscord } from '../ui/icons';

export function LoginButton({ next, solid = true }: { next?: string; solid?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <>
      <button
        type="button"
        className={`btn${solid ? ' btn--solid' : ''}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const e = await loginWithDiscord(next);
          if (e) {
            setErr(e);
            setBusy(false);
          }
        }}
      >
        <IconDiscord />
        {busy ? 'Discord へ移動中…' : 'Discordでログイン'}
      </button>
      {err ? <p className="cmt-err" role="alert">{err}</p> : null}
    </>
  );
}
