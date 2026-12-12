'use client';
// /me/customize: owned items per kind — tap one to equip it (or 「なし」 to take it off); the card on the left is
// re-rendered by the bot after each change. Below: the one-line bio (60 characters).
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { equipItem, saveBio } from '@/app/me/bot-actions';
import { BIO_MAX, ITEM_KINDS, KIND_EN, KIND_LABELS, type Equipped, type InventoryItem, type ItemKind } from '@/lib/bot/types';
import { ItemArt } from './ItemArt';
import { ProfileCard } from './ProfileCard';

type Msg = { ok: boolean; text: string } | null;
const len = (s: string) => [...s].length;

export function CustomizeView({ items, equipped: initial, bio: initialBio }: { items: InventoryItem[]; equipped: Equipped; bio: string | null }) {
  const [equipped, setEquipped] = useState(initial);
  const [ver, setVer] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const [bio, setBio] = useState(initialBio || '');
  const [savedBio, setSavedBio] = useState(initialBio || '');
  const [bioMsg, setBioMsg] = useState<Msg>(null);
  const [bioPending, startBio] = useTransition();

  const equip = (kind: ItemKind, id: string | null) => {
    if (pending || equipped[kind] === id) return;
    setBusy(`${kind}:${id ?? ''}`);
    setMsg(null);
    start(async () => {
      const r = await equipItem(kind, id);
      if (r.ok) {
        setEquipped(r.data.equipped);
        setVer((x) => x + 1);
        const name = id ? items.find((i) => i.id === id)?.name : null;
        setMsg({ ok: true, text: name ? `${name} を着けました。` : `${KIND_LABELS[kind]}を外しました。` });
      } else setMsg({ ok: false, text: r.msg });
      setBusy(null);
    });
  };

  const save = (value: string | null) => {
    if (bioPending) return;
    setBioMsg(null);
    startBio(async () => {
      const r = await saveBio(value);
      if (r.ok) {
        const b = r.data.bio || '';
        setBio(b);
        setSavedBio(b);
        setVer((x) => x + 1);
        setBioMsg({ ok: true, text: b ? '自己紹介を保存しました。' : '自己紹介を消しました。' });
      } else setBioMsg({ ok: false, text: r.msg });
    });
  };

  const over = len(bio) > BIO_MAX;
  const changed = bio.trim() !== savedBio;

  return (
    <div className="mb-cz">
      <div className="mb-cz-card">
        <ProfileCard src={`/api/me/card?v=${ver}`} label="いまのプロフィールカード" />
        <p className="mb-cz-live" role="status" aria-live="polite">
          {msg ? <span className={msg.ok ? 'form-ok' : 'cmt-err'}>{msg.text}</span> : <span>アイテムを選ぶと、すぐにカードに反映されます。</span>}
        </p>
        <Link className="link-arrow mb-cz-more" href="/me/shop">ショップでアイテムを探す <span className="arrow" aria-hidden="true">→</span></Link>
      </div>
      <div className="mb-cz-side">
        {ITEM_KINDS.map((k) => {
          const own = items.filter((i) => i.kind === k);
          return (
            <section key={k} className="mb-slot" aria-labelledby={`slot-${k}`}>
              <h2 className="mb-slot-h" id={`slot-${k}`}>
                <span className="en">{KIND_EN[k]}</span>
                {KIND_LABELS[k]}
                <span className="mb-slot-cur">{equipped[k] ? own.find((i) => i.id === equipped[k])?.name || '装備中' : 'なし'}</span>
              </h2>
              {own.length ? (
                <ul className="mb-owned">
                  <li>
                    <button type="button" className={`mb-own mb-own--none${!equipped[k] ? ' is-on' : ''}`} onClick={() => equip(k, null)} disabled={pending} aria-pressed={!equipped[k]}>
                      <span className="mb-own-art"><span className="mb-art mb-art--off" aria-hidden="true"><span className="en">Off</span></span></span>
                      <span className="mb-own-name">{busy === `${k}:` ? '外しています…' : 'なし'}</span>
                    </button>
                  </li>
                  {own.map((i) => {
                    const on = equipped[k] === i.id;
                    return (
                      <li key={i.id}>
                        <button type="button" className={`mb-own${on ? ' is-on' : ''}${busy === `${k}:${i.id}` ? ' is-busy' : ''}`} onClick={() => equip(k, i.id)} disabled={pending} aria-pressed={on}>
                          <span className="mb-own-art"><ItemArt item={i} /></span>
                          <span className="mb-own-name" title={i.name}>{i.name}</span>
                          {on ? <span className="mb-own-on">装備中</span> : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mb-slot-empty">
                  まだ持っていません。<Link href="/me/shop">ショップで探す <span className="arrow" aria-hidden="true">→</span></Link>
                </p>
              )}
            </section>
          );
        })}

        <section className="mb-slot mb-bio-edit" aria-labelledby="bio-h">
          <h2 className="mb-slot-h" id="bio-h"><span className="en">Bio</span>自己紹介</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!over && changed) save(bio.trim() || null);
            }}
          >
            <label className="sr-only" htmlFor="bio-in">自己紹介(1行・{BIO_MAX}文字まで)</label>
            <div className={`mb-bio-field${over ? ' is-over' : ''}`}>
              <input
                id="bio-in" type="text" value={bio} onChange={(e) => setBio(e.target.value.replace(/[\r\n]+/g, ' '))}
                placeholder="カードに出る、ひとことの自己紹介" autoComplete="off" aria-describedby="bio-count" disabled={bioPending}
              />
              <span id="bio-count" className="mb-bio-count">{len(bio)} / {BIO_MAX}</span>
            </div>
            <div className="mb-bio-act">
              <button type="submit" className="btn btn--sm btn--solid" disabled={bioPending || over || !changed}>{bioPending ? '保存中…' : '保存する'}</button>
              {savedBio ? <button type="button" className="btn btn--sm" onClick={() => save(null)} disabled={bioPending}>消す</button> : null}
            </div>
            {over ? <p className="cmt-err">{BIO_MAX}文字までです。</p> : null}
            {bioMsg ? <p className={bioMsg.ok ? 'form-ok' : 'cmt-err'} role={bioMsg.ok ? 'status' : 'alert'}>{bioMsg.text}</p> : null}
          </form>
        </section>
      </div>
    </div>
  );
}
