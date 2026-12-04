'use client';
// Button that runs a Server Action after an optional confirm(), then shows the result / refreshes.
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { ActionResult } from '@/app/admin/actions';

export function ActionButton({ run, confirmText, label, cls = 'cmt-act', redirectTo }: {
  run: () => Promise<ActionResult>;
  confirmText?: string;
  label: string;
  cls?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  return (
    <span className="act-wrap">
      <button
        type="button"
        className={cls}
        disabled={pending}
        onClick={() => {
          if (confirmText && !window.confirm(confirmText)) return;
          start(async () => {
            const r = await run();
            setMsg(r.ok ? { ok: true, t: r.msg || '完了しました。' } : { ok: false, t: r.error });
            if (r.ok) {
              if (redirectTo) router.push(redirectTo);
              else router.refresh();
            }
          });
        }}
      >
        {pending ? '処理中…' : label}
      </button>
      {msg ? <span className={msg.ok ? 'form-ok' : 'cmt-err'} role="status">{msg.t}</span> : null}
    </span>
  );
}
