# 動的サイト(v3)の共通仕様 — エージェント共通

決定事項(2026-12-04, 運営者):
- 案B：Next.js(App Router, TypeScript)+ Supabase(Postgres / Auth / Storage / Realtime)、Vercel の無料URLで公開
- 選手データは VLR.gg からの自動取得を試す。トーナメント表・結果・日程も自動化(Liquipedia API と VLR.gg)
- Discord Bot は運営者が別プロジェクトで作成中。後で Supabase 経由でつなぐ(今は作らない)
- Claude は Pro プラン(API なし)。ニュース自動下書きは「定期実行の Claude Code セッション」が Supabase に下書きを書き込む方式(API キー不要)

## ディレクトリ(リポジトリ Dalz-gg/VCT)
```
web/                Next.js アプリ(Vercel の Root Directory = web)
supabase/migrations/  SQL(テーブル・RLS・関数)
supabase/seed/      既存 data/*.json → DB の投入スクリプト
ingest/             試合データ取り込み(Node/TS, Vercel Cron または GitHub Actions から実行)
data/ content/      既存の静的サイトのデータ・原稿(移行元。当面 GitHub Pages も残す)
```
既存の静的サイト(ルートの *.html, assets/, scripts/build.mjs)は、Vercel 版が公開されるまで壊さないこと。

## 環境変数(値はリポジトリに書かない)
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`(ブラウザ可)
- `SUPABASE_SERVICE_ROLE_KEY`(サーバー・ingest のみ)
- `ADMIN_DISCORD_IDS`(カンマ区切り。管理ページに入れる Discord ユーザーID)
- `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`(ログインなしコメントのボット判定)
- `CRON_SECRET`(定期実行エンドポイントの保護)
- `COMMUNITY_SYNC_SECRET`(Discord BOT → `POST /api/v1/community/snapshot` の Bearer トークン。BOT 側は `VCTFAN_SYNC_SECRET`)。任意: `COMMUNITY_GUILD_ID`
- `IP_HASH_SALT`
- 任意: `NG_WORDS`(追加のNGワード、カンマ区切り)、`NEXT_PUBLIC_OPERATOR_DISCORD`(プライバシーポリシーに出す運営者の連絡先)
環境変数が無いときもビルドと表示は通ること(ログイン・コメント等は「準備中」表示にフォールバック)。

## テーブル(主要カラムのみ。詳細は migrations が正)
- `profiles`(id = auth.users.id, discord_id, display_name, avatar_url, role: 'member'|'admin', fav_team_slug, created_at)
- `teams`(slug PK, name, short, region, tier, team_color, data jsonb = 既存 data/teams/*.json 全体, updated_at)
- `news`(id text PK = 既存の <date>-<slug>, status: 'draft'|'scheduled'|'published'|'archived', title, summary, body jsonb(段落配列), category, regions text[], teams text[], fact_status: 'confirmed'|'reported'|'unverified', sources jsonb, x_posts text[], x_image jsonb, image_path(Storage), image_credit, published_at, created_by: 'claude'|'admin', updated_at)
- `news_likes`(news_id, profile_id NULL, anon_key NULL(端末ごとのキー), created_at; 1人/1端末1回)
- `comments`(id uuid, news_id, parent_id NULL(返信は1段だけ), profile_id NULL, anon_name NULL, body, status: 'visible'|'hidden'|'deleted', ip_hash, report_count, good_count, created_at)
- `comment_votes`(comment_id, profile_id NULL, anon_key NULL; グッドは1人1回)
- `reports`(id, comment_id, reason, profile_id NULL, anon_key NULL, created_at, resolved)
- `comment_blocks`(id, ip_hash, reason, expires_at, created_by, created_at) — 0005。匿名コメントの一時ブロック(24時間/7日)。admin のみ
- 試合系:
  - `tournaments`(id, slug, name, region, tier, start_date, end_date, status: 'upcoming'|'live'|'finished', source, source_id, bracket jsonb, updated_at)
  - `matches`(id, tournament_id, round_label, bracket_side: 'upper'|'lower'|'final'|null, best_of, team1_slug, team2_slug, team1_name, team2_name, score1, score2, status: 'upcoming'|'live'|'finished', start_time timestamptz, stream_urls jsonb, source, source_id(VLRの試合ID), updated_at)
  - `match_maps`(id, match_id, map_order, map_name, score1, score2, picked_by, status)
  - `players`(id, ign, name, country, team_slug, source_id(VLR player id), updated_at)
  - `player_map_stats`(id, match_map_id, player_id, team_slug, agent, rating, acs, kills, deaths, assists, kd_diff, kast, adr, hs_pct, first_kills, first_deaths)
  - 0007(LIVE): tournaments に name_ja, short_name, location, summary, stages jsonb([{key,label,format}]), stream_urls(既定の配信), display_order, is_featured。matches に stage, match_number, bracket_round, bracket_slot, next_match_id/next_match_slot(勝者の行き先), loser_next_match_id/loser_next_match_slot(敗者の行き先), vod_urls, time_tbd, note。players に photo_path, role。`player_teams`(所属履歴)。matches / match_maps は Realtime の publication に追加
  - 0008(試合結果の詳細): match_maps に rounds jsonb([{w,side,how,est?}])・vod_url・detail_note。player_map_stats に sides jsonb({atk:{k,d,a},def:{k,d,a}})。matches に stats_source。試合後に web/scripts/import-negitaku.ts で Negitaku.org の試合ページから作る。Negitaku に試合ページがない大会(Red Bull Home Ground など)は `<試合ID>=vlr:<VLR.gg の試合ページ>` で VLR.gg だけから作る(運営者が手で依頼したときだけ。定期実行では使わない)(試合ページ /matches/[id] の「試合結果」:マップ切替・ラウンド経緯・全体/アタッカー/ディフェンダー)
- 後回し: levels, prediction_points(換金不可の予想ポイント)

## 権限(RLS)
- 公開読み取り: published news、visible comments、teams、試合系すべて
- コメント投稿: 誰でも可(ただしサーバーの Route Handler 経由のみ。Turnstile と連投制限をサーバーで確認してから service role で insert)。直接 insert は不可
- いいね・グッド・通報: 同様にサーバー経由、1人/1端末1回
- news / teams / 試合系の書き込み: admin か service role のみ
- 通報が3件で自動 hidden(DBトリガー)、管理ページで戻せる
- ip_hash = sha256(IP + IP_HASH_SALT)。30日を過ぎたものは毎晩 NULL に(/api/cron/cleanup、Vercel Cron)
- Turnstile のキーが無いあいだは、匿名コメントの連投制限を厳しく(1回/60秒・5回/時)+ honeypot。キーを入れると自動で Turnstile を使う

## 実装メモ(P0 step 2 / P1、2026-12-04)
- 詳細は web/README.md の「Supabase」。ニュースは Supabase から読み ISR(5分)、管理ページの保存で revalidatePath
- 管理者 = profiles.role='admin' または ADMIN_DISCORD_IDS。初回ログイン時に role を admin に上げる
- /admin(ニュース編集・コメント管理)、/me(プロフィール)、/privacy、/terms

## デザイン
既存の `assets/css/site.css` / `assets/js/site.js` と content/DESIGN.md(押せる・押せないのルール含む)をそのまま使う。見た目は今の公開サイトと同じにする。

## 実装メモ(P3 LIVE、2026-12-05)
- データ元：VLR.gg は書面の許可待ち、Liquipedia は LPDB キー申請中。**当面は /admin/live の手入力だけ**。定期実行はしない。VLR 由来のデータ(ingest/samples)は公開しない
- 公開ページ：/live(配信中・今日/これから・最近の結果・大会)、/live/[大会](トーナメント表：PC は全体図＋線、スマホはラウンド切り替え、日程と結果)、/matches/[id](スコア・マップ・選手スタッツ)、/players/[id](大会/エージェント/マップ別)、チームページに「試合」タブ
- 更新：ISR(30〜300秒)＋管理ページ保存時の revalidatePath。開いているページは Realtime(matches / match_maps)で再読み込み、無ければ30秒ポーリング
- スマホのタブバー：ホーム / 大会 / LIVE / チーム / ニュース(日本はメニューとPCのヘッダーへ)。試合中は LIVE に赤い点
- 管理：/admin/live(大会・試合の CRUD、スマホ用スコア入力、試合終了で勝者/敗者を次の試合へ自動で進める、マップごとのスタッツ貼り付けと選手の自動登録)
- 取り込み口：POST /api/ingest/upsert(INGEST_ENABLED=1 かつ CRON_SECRET。ingest CLI の --push)。許可が出るまで無効
- SQL：supabase/setup-0007.sql → supabase/seed/seed-live.sql の順に実行

## 実装メモ(チームの編集、2026-12-08)
- /admin/teams(一覧)→ /admin/teams/<slug>(基本・ロゴ・チームの画像・紹介文・実績・選手と写真・スタッフ・リンク・活動休止)
- 保存すると public.teams の data にチーム全体を `_admin: { edited_at }` 付きで入れる。サイト(lib/data/teams.ts)は `_admin` のある行だけを data/teams/*.json の代わりに使う。「元のデータに戻す」で JSON ファイルの内容に戻る
- 画像は news-images バケットの `teams/<slug>/…` にブラウザから直接アップロード(署名付きURL)。assetPath / assetSrc はこのパスも受け付ける
- 新しい SQL は不要(0004 のバケットと 0006 の権限をそのまま使う)。新しいチームの追加は今は JSON ファイルから

## サイトの設定(トップ画像)

- 管理ページの「トップ画像」(/admin/site)で、トップページのいちばん上の画像を変えられます。画像は Storage の `news-images/site/home-hero-<時刻>.<拡張子>` に入ります。
- 設定はマイグレーションなしで `public.teams` の予約行(slug `site-settings`、`data._site.home_hero`)に保存します。チームの読み込みは `_admin` の付いた、data/teams にあるチームだけを使うので、この行はチーム一覧には出ません。
- 何も設定していないときは、はじめの画像(トロフィーの写真、`assets/img/home/trophy-*.webp`)を表示します。
