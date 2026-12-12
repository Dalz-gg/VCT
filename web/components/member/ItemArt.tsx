// Small visual of a shop item: thumbnail from the bot (backgrounds / fonts), the title text, or the colour swatch.
import { KIND_EN, safeHex, type ShopItem } from '@/lib/bot/types';

export function ItemArt({ item }: { item: Pick<ShopItem, 'id' | 'kind' | 'name' | 'value' | 'has_thumb'> }) {
  if (item.has_thumb) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="mb-art-img" src={`/api/me/thumb/${encodeURIComponent(item.id)}`} alt="" width={480} height={256} loading="lazy" />;
  }
  if (item.kind === 'color') {
    const c = safeHex(item.value) || '#8B978F';
    return (
      <span className="mb-art mb-art--color" style={{ ['--sw' as string]: c }}>
        <span className="mb-art-hex">{c.toUpperCase()}</span>
      </span>
    );
  }
  if (item.kind === 'title') {
    return (
      <span className="mb-art mb-art--title">
        <span className="mb-art-tag">{item.value || item.name}</span>
      </span>
    );
  }
  return (
    <span className="mb-art mb-art--none">
      <span className="en">{KIND_EN[item.kind]}</span>
    </span>
  );
}
