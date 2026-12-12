# supabase/ — データベース(Phase P0)

Supabase(Postgres / Auth / Storage)の定義です。仕様は `content/BACKEND.md`、列の詳細はこのフォルダの `migrations/*.sql` が正です。

```
migrations/0001_init.sql              テーブル・制約・インデックス・updated_at トリガー
migrations/0002_functions_triggers.sql is_admin()、Discord ログイン時の profiles 自動作成、返信1段の制限、いいね/グッド数、通報3件で自動非表示
migrations/0003_rls.sql               RLS(行の読み書き権限)・権限・公開用ビュー
migrations/0004_storage.sql           Storage バケット news-images(誰でも読める・管理者だけ書ける)
migrations/0005_moderation.sql        comment_blocks(匿名コメントの IP ハッシュ一時ブロック。管理者のみ)
setup-0005.sql                        0005 だけを SQL Editor で当てるためのファイル(0001〜0004 適用済みのプロジェクト用)
migrations/0006_grants.sql            API ロールへの権限(新しいプロジェクトは自動で付かない)
migrations/0007_live.sql              LIVE:トーナメント表の位置・勝ち上がり、配信/VOD、大会のステージ・既定配信、選手の写真/ロール、player_teams、Realtime
migrations/0008_match_details.sql     試合後の詳細:ラウンド経緯(match_maps.rounds)、マップごとのVOD、攻守別 K/D/A(player_map_stats.sides)、出典
migrations/0009_community.sql         Discord BOT のコミュニティ成績(レベル・DP・実績・予想)、ランキング公開ビュー、profiles.show_in_ranking
migrations/0010_site_settings.sql     サイト設定 site_settings(管理ページ「トップ画面」:トップの見出し・説明文・ボタン・画像)
setup-0006.sql / setup-0007.sql / setup-0008.sql / setup-0009.sql / setup-0010.sql  それぞれ単独で当てるためのファイル(何度実行しても大丈夫)
setup-all.sql                         0001〜0010 をまとめたもの(新規プロジェクト用)
updates/2026-12-08-match-details.sql  0008 + 日本予選 Playoffs 11試合のラウンド経緯・選手スタッツ(出典 Negitaku.org・VLR.gg)
seed/seed-live.sql                    日本予選 Playoffs・Finals のトーナメント表(14試合、12/2〜12/3 の結果)
seed/seed-redbull-home-ground-2026.sql  Red Bull Home Ground 2026(グループ2組・プレーオフ、全25試合の日程。結果なし)
seed/seed.mjs                         data/*.json → teams / news / x_posts に投入
tests/                                ローカル PostgreSQL での動作テスト(本番では実行しない)
```

## 1. マイグレーションを当てる

新しいプロジェクトなら **`setup-all.sql`(0001〜0010)を SQL Editor で1回 Run** するのがいちばん簡単です。個別に当てる場合は **0001 → 0002 → … → 0007 の順**に実行します。

**A. ダッシュボードの SQL Editor(いちばん簡単)**
Supabase ダッシュボード → SQL Editor → New query に各ファイルの中身を貼って Run。4回くり返します。

**B. Supabase CLI**
```bash
# リポジトリのルートで(初回だけ)
npx supabase init            # supabase/config.toml ができる(既存ファイルは消えません)
npx supabase login
npx supabase link --project-ref <プロジェクトID>
# 以降、マイグレーションを追加したら
npx supabase db push
```

> `tests/stubs.sql` はテスト専用です。本番のプロジェクトでは**絶対に実行しない**でください(auth / storage の偽物を作るファイルです)。

あわせてダッシュボードで:
- Authentication → Providers → **Discord** を有効にし、Discord Developer Portal の Client ID / Secret を入れる
- Authentication → URL Configuration に Vercel の URL(とローカルの `http://localhost:3000`)を登録

### 追加: 0005(コメントの IP ブロック)

0001〜0004 をすでに当てたプロジェクトでは、**`setup-0005.sql` の中身を SQL Editor に貼って Run** してください(何度実行しても大丈夫)。管理ページの「24時間ブロック」「7日間ブロック」で使います。未適用でもサイトは動き、管理ページに案内が出ます。

### 追加: 0007(LIVE)

0001〜0006 を当てたプロジェクトでは、SQL Editor で次の順に Run してください(どちらも何度実行しても大丈夫です)。
1. **`setup-0007.sql`** — 列・`player_teams`・権限・RLS・Realtime(`supabase_realtime` に matches / match_maps を追加)
2. **`seed/seed-live.sql`** — 日本予選 Playoffs・Finals(8チーム、14試合)。事実は data/japan.json と data/news の記事だけから(VLR.gg のデータは使っていません)。12/4 以降の結果は入っていないので、/admin/live で入れてください。再実行しても、管理ページで直した内容は上書きしません。

> ローワー2回戦の組み合わせ(アッパー準決勝の敗者がどちらの試合に入るか)は記事に無かったため、一般的なクロス(準決勝1の敗者 → ローワー2回戦の2試合目)にしています。12/5 の試合を「試合終了」する前に公式の表と見比べ、違えば /admin/live の「敗者の行き先」を直してください。

Realtime はダッシュボードの Database → Publications でも確認できます(`supabase_realtime` に matches と match_maps)。公開ページは Realtime が無くても 30 秒ごとに更新されます。

### 追加: 0008(試合結果の詳細:ラウンド経緯・攻守別スタッツ)

**`updates/2026-12-08-match-details.sql` を SQL Editor に貼って Run** してください(0008 の列追加 + 12/1〜12/6 の11試合分のデータ。何度実行しても大丈夫)。
未適用でも試合ページは動き、選手の K/D/A・エージェントだけが出ます(列が無いあいだは攻守の切り替えとラウンド経緯が出ません)。

- `match_maps.rounds` … 1ラウンド1要素 `{"w":1|2,"side":"atk"|"def","how":"elim"|"boom"|"defuse"|"time"}`(w=勝者、1は試合の team1、side=勝者の攻守)。出典に無いラウンドを最終スコアから補ったものは `"est":true`(勝ち方は null)
- `player_map_stats.sides` … `{"atk":{"k","d","a"},"def":{"k","d","a"}}`
- `match_maps.vod_url` / `detail_note`、`matches.stats_source`(ページに「データ出典」として表示)

**試合のあとにデータを入れる**(リアルタイムではなく、試合後にまとめて):
```bash
cd web
# 試合ID=Negitaku の試合ページ。--sql で SQL Editor 用のファイル、--write で REST に直接(鍵をプロキシが付ける環境だけ)
NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co node scripts/import-negitaku.ts \
  12=https://www.negitaku.org/tournaments/vct/2027/japan/kickoff-qualifier/matches/m12/ \
  --vlr 12=https://www.vlr.gg/<試合ID>/<…>   `# 任意:Rating・ACS・KAST・ADR・HS%・FK・FD(全体と攻守別)` \
  --sql ../supabase/updates/<日付>-details.sql
```
K/D/A・ラウンド経緯は Negitaku、Rating 以下は VLR.gg。Negitaku の記録が途中までのマップは、VLR の記録が最終スコアと合えばそちらを使います。
チーム名・マップ名・マップのスコアがこちらのデータと一致しないマップは入れません(警告を表示)。マップ画像・エージェントのアイコンは `assets/img/maps/<名前>.webp`・`assets/img/agents/<名前>.webp`(小文字英数字のみ。例 `sunset.webp`・`kayo.webp`)に置くと自動で使われます。今入っている画像は `node web/scripts/fetch-valorant-art.mjs && node web/scripts/sync-static.mjs` で valorant-api.com から取り込んだもので、新しいエージェント・マップが出たら同じコマンドで追加できます。

### 追加: 0009(コミュニティ:Discord BOT のレベル・DP・実績・予想成績)

**`setup-0009.sql` を SQL Editor に貼って Run** してください(何度実行しても大丈夫)。
未適用でもサイトは動き、/community と /me のコミュニティ欄に「準備中」が出ます。

- `community_guilds` … BOT が同期するサーバー(名前・アイコン・最終同期 `synced_at`)。誰でも読める
- `community_members` … (guild_id, discord_id) ごとのレベル・XP・DP・メッセージ数・VC 時間・デイリー連続・称号・実績(jsonb)・予想成績。
  **書けるのはサイトのサーバー(service role)だけ**。anon は読めず、ログイン中の人は自分の行だけ読めます(マイページ用)
- `profiles.show_in_ranking` … マイページの「ランキングに表示する」(既定 true)
- `community_ranking`(ビュー)… 公開ランキング。**VCT FAN に Discord でログインし、`show_in_ranking` がオンの人だけ**。discord_id と実績の一覧は出しません

データは BOT が `POST /api/v1/community/snapshot` に送ります(`Authorization: Bearer <COMMUNITY_SYNC_SECRET>`、Vercel の環境変数)。
1回の送信がそのサーバーの全メンバーで、送信に含まれないメンバーの行は削除されます。古い `generated_at` の送信は 409 で拒否します。
本文の形式は `web/lib/community/validate.ts` が正です。表示するサーバーは `COMMUNITY_GUILD_ID`(任意)、無ければ最後に同期したサーバーです。

### 追加: 0010(サイト設定:トップ画面)

**`setup-0010.sql` を SQL Editor に貼って Run** してください(何度実行しても大丈夫)。
管理ページの「トップ画面」(/admin/site)で、トップページの最初の画面(小見出し・見出し・説明文・ボタン2つ・画像)を保存できるようになります。
未適用でもサイトは動き、トップは最初から入っている内容(または以前に保存したトップ画像)のまま表示されます。保存しようとすると案内が出ます。

- `site_settings` … key → JSON(`home_top` がトップ画面)。**誰でも読める・書けるのは管理者だけ**(RLS `is_admin()`)。値の形式と検証は `web/lib/site-settings.ts` が正です

### 追加: Red Bull Home Ground 2026

**`seed/seed-redbull-home-ground-2026.sql` を SQL Editor で Run**(何度実行しても大丈夫。管理ページで直した内容は上書きしません)。
グループ(Group Sage / Group Brimstone)20試合の日本時間の日程と、プレーオフ5試合の枠(準々決勝2・準決勝2・決勝、対戦カード未定)が入ります。
出場チームの内訳・大会の基本情報・未定事項・出典は `data/tournaments.json`、ロゴは `assets/img/tournaments/redbullhomeground2026.webp` です。
プレーオフの形式は未発表です。公式の表が出たら /admin/live で対戦カードを入れてください(4チーム制なら準々決勝の2試合を削除)。
