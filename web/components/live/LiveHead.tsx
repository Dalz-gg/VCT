// Compact header of the LIVE pages: big EN word + JP title + one line, 「最終更新」 on the right.
import type { ReactNode } from 'react';
import { BackToLive } from './BackToLive';
import { LiveRefresher } from './LiveRefresher';

export function LiveHead({ en, jp, lead, refresh = false, extra, cls = '', back = false }: { en: string; jp: string; lead?: ReactNode; refresh?: boolean; extra?: ReactNode; cls?: string; back?: boolean }) {
  return (
    <section className={`lh${cls ? ` ${cls}` : ''}`}>
      {back ? <div className="wrap lh-back ld"><BackToLive /></div> : null}
      <div className="wrap lh-row">
        <div className="lh-titles">
          <p className="lh-en en ld" aria-hidden="true">{en}</p>
          <h1 className="lh-jp ld" style={{ ['--i' as string]: 1 }}>{jp}</h1>
        </div>
        <div className="lh-side ld" style={{ ['--i' as string]: 2 }}>
          {lead ? <p className="lh-lead">{lead}</p> : null}
          {refresh ? <LiveRefresher /> : null}
        </div>
        {extra}
      </div>
    </section>
  );
}

/** Dev-only note when DEV_LIVE_FIXTURE serves sample data. */
export const FixtureNote = ({ on }: { on: boolean }) =>
  on ? <p className="fixture-note wrap">DEV_LIVE_FIXTURE：開発用のサンプルデータです(本番ビルドでは無効)。</p> : null;
