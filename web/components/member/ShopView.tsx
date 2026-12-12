'use client';
// /me/shop: items by kind (tabs) with thumbnails; picking one shows the try-on card (bot render with that item),
// details and 購入 → confirmation → result. Owned items can be equipped right here. Mobile: the preview is a sheet.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { buyItem, equipItem } from '@/app/me/bot-actions';
import { ITEM_KINDS, KIND_EN, KIND_LABELS, type ItemKind, type ShopItem } from '@/lib/bot/types';
import { ItemArt } from './ItemArt';
import { ProfileCard } from './ProfileCard';
import { Coin, useWallet, WalletChip } from './wallet';

type Msg = { ok: boolean; text: string } | null;

export function ShopView({ items: initial, kinds, wallet }: { items: ShopItem[]; kinds: Partial<Record<ItemKind, string>>; wallet: boolean }) {
  const w = useWallet();
  const [items, setItems] = useState(initial);
  const present = ITEM_KINDS.filter((k) => items.some((i) => i.kind === k));
  const [kind, setKind] = useState<ItemKind>(present[0] || 'background');
  const [sel, setSel] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const buyBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirm) buyBtn.current?.focus({ preventScroll: true });
  }, [confirm]);
  const label = (k: ItemKind) => kinds[k] || KIND_LABELS[k];
  const list = useMemo(() => items.filter((i) => i.kind === kind), [items, kind]);
  const item = sel ? items.find((i) => i.id === sel) || null : null;

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSel(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item]);

  const pick = (id: string) => {
    if (pending) return;
    setSel(id);
    setConfirm(false);
    setMsg(null);
  };

  const buy = () => {
    if (!item || pending) return;
    start(async () => {
      const r = await buyItem(item.id);
      if (r.ok) {
        w.setDp(r.data.dp);
        setItems((xs) => xs.map((x) => (x.id === item.id ? { ...x, ...r.data.item, owned: true } : x)));
        setMsg({ ok: true, text: r.data.message || `${item.name} を買いました。` });
      } else {
        setMsg({ ok: false, text: r.msg });
        if (r.code === 'already_owned') setItems((xs) => xs.map((x) => (x.id === item.id ? { ...x, owned: true } : x)));
      }
      setConfirm(false);
    });
  };

  const equip = () => {
    if (!item || pending) return;
    start(async () => {
      const r = await equipItem(item.kind, item.id);
      if (r.ok) {
        setItems((xs) => xs.map((x) => (x.kind === item.kind ? { ...x, equipped: r.data.equipped[x.kind] === x.id } : x)));
        setMsg({ ok: true, text: `${item.name} を着けました。` });
      } else setMsg({ ok: false, text: r.msg });
    });
  };

  const short = item ? Math.max(0, item.price - w.dp) : 0;

  return (
    <div className="mb-shop">
      <div className="mb-shop-main">
        <div className="mb-shop-bar">
          <div className="mb-kinds" role="tablist" aria-label="アイテムの種類">
            {present.map((k) => (
              <button key={k} type="button" role="tab" aria-selected={k === kind} className="mb-kind" onClick={() => setKind(k)}>
                <span className="en">{KIND_EN[k]}</span>
                <span className="mb-kind-l">
                  {label(k)}
                  <span className="mb-kind-n">{items.filter((i) => i.kind === k).length}</span>
                </span>
              </button>
            ))}
          </div>
          <div className="mb-shop-meta">
            <WalletChip wallet={wallet} />
            <p className="mb-shop-own">
              <span>所持</span>
              <span className="mb-shop-own-v"><b>{items.filter((i) => i.owned).length}</b> / {items.length}</span>
            </p>
          </div>
        </div>
        <ul className="mb-items" role="tabpanel" aria-label={label(kind)} key={kind}>
          {list.map((i, n) => (
            <li key={i.id} style={{ ['--i' as string]: n }}>
              <button type="button" className={`mb-item${i.id === sel ? ' is-sel' : ''}${i.owned ? ' is-owned' : ''}`} onClick={() => pick(i.id)} aria-pressed={i.id === sel}>
                <span className="mb-item-art"><ItemArt item={i} /></span>
                <span className="mb-item-b">
                  <span className="mb-item-name" title={i.name}>{i.name}</span>
                  {i.equipped ? (
                    <span className="mb-tag mb-tag--on">装備中</span>
                  ) : i.owned ? (
                    <span className="mb-tag">所持</span>
                  ) : (
                    <span className={`mb-price${i.price > w.dp ? ' is-short' : ''}`}><Coin />{i.price.toLocaleString('ja-JP')}<small>FP</small></span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!list.length ? <p className="cm-empty">いまはこの種類の商品はありません。</p> : null}
      </div>

      <aside className={`mb-prev${item ? ' is-open' : ''}`} aria-label="試着とくわしい情報">
        {item ? <button type="button" className="mb-prev-scrim" aria-label="閉じる" onClick={() => setSel(null)} tabIndex={-1} /> : null}
        <div className="mb-prev-in">
          <div className="mb-prev-head">
            <p className="mb-prev-t"><span className="en">{item ? 'Try On' : 'Preview'}</span>{item ? '試着' : 'いまのカード'}</p>
            {item ? <button type="button" className="mb-x" onClick={() => setSel(null)} aria-label="試着を閉じる">閉じる</button> : null}
          </div>
          <ProfileCard src={item ? `/api/me/card?try_kind=${item.kind}&try_item=${encodeURIComponent(item.id)}` : '/api/me/card'} label={item ? `${item.name} を試着したカード` : 'いまのプロフィールカード'} />
          {item ? (
            <div className="mb-prev-body">
              <p className="mb-prev-kind">{label(item.kind)}</p>
              <h2 className="mb-prev-name">{item.name}</h2>
              {item.description ? <p className="mb-prev-desc">{item.description}</p> : null}
              {!item.owned ? (
                <p className="mb-prev-price"><Coin /><b>{item.price.toLocaleString('ja-JP')}</b><small>FP</small></p>
              ) : null}
              {msg ? <p className={msg.ok ? 'form-ok mb-msg' : 'cmt-err mb-msg'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</p> : null}
              <div className="mb-prev-act">
                {item.owned ? (
                  item.equipped ? (
                    <>
                      <span className="mb-tag mb-tag--on mb-tag--lg">装備中</span>
                      <Link className="link-arrow" href="/me/customize">着せ替えへ <span className="arrow" aria-hidden="true">→</span></Link>
                    </>
                  ) : (
                    <button type="button" className="btn btn--solid" onClick={equip} disabled={pending}>{pending ? '着けています…' : '着ける'}</button>
                  )
                ) : !wallet ? (
                  <p className="mb-prev-note">まだ財布がありません。Discord サーバーで報酬を受け取ると作られます。</p>
                ) : confirm ? (
                  <div className="mb-confirm" role="group" aria-label="購入の確認">
                    <p><b>{item.name}</b> を <b>{item.price.toLocaleString('ja-JP')} FP</b> で買いますか?</p>
                    <p className="mb-confirm-sub">買ったあとの残り {(w.dp - item.price).toLocaleString('ja-JP')} FP</p>
                    <div className="btns">
                      <button type="button" className="btn btn--solid" onClick={buy} disabled={pending} ref={buyBtn}>{pending ? '購入中…' : '買う'}</button>
                      <button type="button" className="btn" onClick={() => setConfirm(false)} disabled={pending}>やめる</button>
                    </div>
                  </div>
                ) : short > 0 ? (
                  <button type="button" className="btn" disabled>FP が足りません(あと {short.toLocaleString('ja-JP')})</button>
                ) : (
                  <button type="button" className="btn btn--solid" onClick={() => { setConfirm(true); setMsg(null); }}>購入する</button>
                )}
              </div>
            </div>
          ) : (
            <p className="mb-prev-hint">アイテムを選ぶと、そのアイテムを着けたカードを試着できます。試着は保存されません。</p>
          )}
        </div>
      </aside>
    </div>
  );
}
