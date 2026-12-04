'use client';
// Header account button (inside .head-bar, between the header links and MENU).
//   not configured → flat 「ログイン準備中」(not a button)
//   logged out     → 「Discordでログイン」 outline button
//   logged in      → avatar button → menu: プロフィール / 管理ページ (admins) / ログアウト
// State comes from /api/me (the pages themselves are static).
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { loginWithDiscord } from '@/lib/supabase/login';
import { Avatar } from '../ui/Avatar';
import { IconChevronDown, IconDiscord } from '../ui/icons';

type Me = { configured: boolean; user: { name: string; avatar: string | null; isAdmin: boolean; dev?: boolean } | null };

export function AccountSlot() {
  const [me, setMe] = useState<Me | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { configured: false, user: null }))
      .then((j: Me) => live && setMe(j))
      .catch(() => live && setMe({ configured: false, user: null }));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (!me) return <div className="acct acct--wait" aria-hidden="true" />;
  if (!me.configured)
    return (
      <div className="acct">
        <span className="acct-soon" title="ログイン機能は準備中です">
          <IconDiscord size={16} />
          <span className="acct-soon-t">ログイン準備中</span>
        </span>
      </div>
    );
  if (!me.user)
    return (
      <div className="acct">
        <button
          type="button"
          className="acct-login"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const err = await loginWithDiscord();
            if (err) {
              setBusy(false);
              alert(err);
            }
          }}
          aria-label="Discordでログイン"
        >
          <IconDiscord />
          <span className="acct-login-t">{busy ? '移動中…' : 'ログイン'}</span>
        </button>
      </div>
    );
  const u = me.user;
  return (
    <div className="acct" ref={box}>
      <button type="button" className="acct-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-label={`${u.name} のメニュー`}>
        <Avatar src={u.avatar} name={u.name} size={30} />
        <IconChevronDown />
      </button>
      {open ? (
        <div className="acct-menu" role="menu">
          <p className="acct-who">
            <span className="acct-name">{u.name}</span>
            {u.isAdmin ? <span className="acct-role">{u.dev ? 'DEV ADMIN' : 'ADMIN'}</span> : null}
          </p>
          <Link role="menuitem" className="acct-item" href="/me" onClick={() => setOpen(false)}>
            プロフィール<span className="arrow" aria-hidden="true">→</span>
          </Link>
          {u.isAdmin ? (
            <Link role="menuitem" className="acct-item" href="/admin" onClick={() => setOpen(false)}>
              管理ページ<span className="arrow" aria-hidden="true">→</span>
            </Link>
          ) : null}
          {u.dev ? null : (
            <form action="/auth/signout" method="post">
              <button role="menuitem" type="submit" className="acct-item acct-item--out">
                ログアウト
              </button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
