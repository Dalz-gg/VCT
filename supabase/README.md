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
setup-0006.sql / setup-0007.sql       それぞれ単独で当てるためのファイル(何度実行しても大丈夫)
setup-all.sql                         0001〜0007 をまとめたもの(新規プロジェクト用)
seed/seed-live.sql                    日本予選 Playoffs・Finals のトーナメント表(14試合、12/2〜12/3 の結果)
seed/seed.mjs                         data/*.json → teams / news / x_posts に投入
tests/                                ローカル PostgreSQL での動作テスト(本番では実行しない)
```

## 1. マイグレーションを当てる

新しいプロジェクトなら **`setup-all.sql`(0001〜0007)を SQL Editor で1回 Run** するのがいちばん簡単です。個別に当てる場合は **0001 → 0002 → … → 0007 の順**に実行します。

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

## 2. 既存データを入れる(seed)

```bash
cd supabase
npm install
npm run seed:dry                      # DB に触れずに変換だけ確認(件数とサンプルを表示)
SUPABASE_URL=https://<id>.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<service role key> \
npm run seed
```

- `data/teams/*.json` → `teams`(JSON 全体を `data` 列に保存)
- `data/news/*.json` → `news`(id はそのまま、`status='published'`、`created_by='admin'`、`published_at` は記事の日付の 0:00 JST、JSON の `status` は `fact_status` へ)
- `data/x-posts.json` → `x_posts`(X の埋め込みが読めないときの代替テキスト)
- 何度実行しても同じ結果になります(主キーで upsert)。**ただし DB 側で編集した記事も JSON の内容で上書きされる**ので、管理ページで記事を直し始めたあとは実行しないでください。
- service role key はリポジトリに書かないこと(ターミナルで一時的に渡すだけ)。

## 3. 自分を管理者にする

Discord でサイトに1回ログインすると `profiles` に行ができます。そのあと SQL Editor で:

```sql
update public.profiles
   set role = 'admin'
 where discord_id = '123456789012345678';   -- 自分の Discord ユーザーID

-- 確認
select id, discord_id, display_name, role from public.profiles where role = 'admin';
```

Discord ユーザーID は、Discord の 設定 → 詳細設定 → 開発者モード を ON にして、自分のアイコンを右クリック → 「ユーザーIDをコピー」で取れます。
(Web 側の `ADMIN_DISCORD_IDS` は管理ページに入れるかどうかの判定、こちらの `role='admin'` は DB の書き込み権限です。両方に同じ ID を入れてください。)

## 4. テーブルの役割

| テーブル | 用途 | 誰が読める | 誰が書ける |
|---|---|---|---|
| `profiles` | ログインユーザー(Discord)。`role` は `member` / `admin` | 本人・管理者 | 本人(表示名・推しチームなど。`role` と `discord_id` は不可)・管理者 |
| `teams` | チーム。`data` に旧 JSON 全体 | 誰でも | 管理者 |
| `news` | ニュース。`draft` → `scheduled` / `published` → `archived` | `published` と、公開時刻を過ぎた `scheduled`(管理者は全部) | 管理者 |
| `news_likes` | 記事のいいね(1人/1端末1回) | 本人の分・管理者 | サーバー経由のみ(削除は管理者) |
| `comments` | コメント。返信は1段だけ | `visible` かつ公開中の記事のもの(管理者は全部) | 投稿はサーバー経由のみ。非表示・削除は管理者 |
| `comment_votes` | コメントのグッド(1人/1端末1回) | 本人の分・管理者 | サーバー経由のみ |
| `reports` | コメントの通報。未解決が3件で自動 `hidden` | 管理者 | 投稿はサーバー経由のみ。解決は管理者 |
| `tournaments` / `matches` / `match_maps` / `players` / `player_map_stats` / `player_teams` | 試合データ(今は /admin/live で手入力。許可が出たら ingest も) | 誰でも | 管理者・ingest(service role) |
| `x_posts` | X 投稿の代替テキスト | 誰でも | 管理者・seed |

ビュー:
- `public_profiles` — コメント投稿者の表示名・アイコンだけを公開(discord_id や role は出ない)
- `comments_public` — 読めるコメント + 投稿者名・アイコン(`ip_hash` は出ない)

「サーバー経由のみ」= Next.js の Route Handler が Turnstile と連投制限を確認してから **service role** で insert する、という意味です。ブラウザ(anon key)からの直接 insert は権限エラーになります。

### Web 側の実装メモ
- `comments` の `ip_hash` は anon / authenticated から読めないよう列単位で権限を外しています。`from('comments').select('*')` はエラーになるので、**列を指定するか `comments_public` を使って**ください。
- いいね等の重複は一意制約で防いでいます。サーバーでは `upsert(..., { onConflict: 'news_id,profile_id', ignoreDuplicates: true })`(端末なら `news_id,anon_key`)のように書けます。
- 件数は `news.like_count`、`comments.good_count`、`comments.report_count`(未解決の通報数)にトリガーで入ります。
- 管理ページで `hidden` → `visible` に戻すと、そのコメントの未解決の通報は自動で「解決済み」になります(すぐ再び非表示にならないように)。
- 画像は Storage の `news-images` バケットに置き、パスを `news.image_path` に入れます。公開 URL は `supabase.storage.from('news-images').getPublicUrl(path)`。

## 5. ローカルでのテスト

PostgreSQL 16 があれば、クラウドのプロジェクトなしで確認できます。

```bash
# postgres の superuser で
bash supabase/tests/run.sh
```

一時 DB を作り、`tests/stubs.sql`(auth.users / auth.uid() / storage / API ロールの代用品)→ migrations → `tests/rls_test.sql` の順に実行して `ALL TESTS PASSED`、3回目に `tests/live_test.sql`(0007 の再実行、seed-live.sql の内容と再実行、anon / 一般ユーザーは書けない・管理者は書ける、勝ち上がりの制約、Realtime の publication)で `LIVE TESTS PASSED`。続けて新しい DB で `tests/server_sql_test.sql`(Next.js のサーバーコードが使う SQL: service role での投稿・いいね・通報・管理操作、comments_public、レート制限のクエリ、comment_blocks、30日クリーンアップ)を実行して `SERVER SQL TESTS PASSED` と出れば成功です。
確認している内容: Discord 情報から profiles 自動作成、anon は公開記事だけ読める、anon / ログインユーザーはコメント・いいね・通報を直接 insert できない、`ip_hash` は読めない、一般ユーザーは記事を編集できず自分の role も変えられない、管理者は記事・チーム・試合データを編集でき画像をアップロードできる、返信の返信は不可、通報3件で非表示と管理者による復帰、いいね/グッドの件数と重複防止、各種制約。
