# VCT FAN（サイト）— Claude 向けメモ

VALORANT Champions Tour の日本語の非公式ファンサイト。本番: https://vct-sigma.vercel.app/
Discord BOT（VCT FAN JP）は別リポジトリ Dalz-gg/dalz-VCT。BOT の話はそちらのチャットで扱う。

## 話し方・見た目
- 返事は日本語で短く。初心者にも分かる言葉で。
- デザインは VALORANT 風: 角を斜めに切った四角。丸い「AIっぽい」UI や、カラフルな絵文字は使わない。

## 構成
- `web/` … Next.js（App Router）。Vercel に自動デプロイ。`web/AGENTS.md` も読むこと（この Next.js は新しい版）。
- `supabase/migrations/` … DB のスキーマ。データは Supabase（`https://hxxgueyiacjneleyfonx.supabase.co`）。
- `content/AUTOMATION.md` … ニュース・試合データの書き方のルール（必ず従う）。
- 主なテーブル: `tournaments` / `matches` / `match_maps` / `players` / `player_map_stats` / `news` / `teams`。

## 作業の流れ
- 機能ごとに 1 PR。作ったら自分で「Squash and merge」までする:
  `gh api -X PUT repos/Dalz-gg/VCT/pulls/N/merge -f merge_method=squash -f commit_title="... (#N)"`
- force push しない。main を取り込むときは `git merge origin/main`。
- 確認（`web/` で）: `npx tsc --noEmit -p .` / `npm test` / `npx next build`
- データだけの更新（試合結果・ニュース）は PR 不要。Supabase REST に直接書く。

## Supabase へのアクセス
- クラウド環境ではプロキシがキーを自動で付ける。**apikey / Authorization ヘッダーを自分で付けない。キーを探したり表示・保存したりしない。**
- 例: `curl -s "$U/matches?id=eq.35&select=*"`（`U=https://hxxgueyiacjneleyfonx.supabase.co/rest/v1`）
- 書き込み: `-X PATCH` / `-X POST` に `-H "Content-Type: application/json" -H "Prefer: return=minimal"`。
- Node のスクリプトは `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt` を付けて動かす。

## 試合結果を入れる手順
1. `matches` の score1/score2/status=finished を更新。
2. `match_maps` は match_id で消してから入れ直す（map_order, map_name, score1, score2, picked_by, status）。
3. 勝者を `next_match_id` / `next_match_slot`（1=team1, 2=team2）へ進める。slug と name の両方を入れる。
4. 選手スタッツ: `web/scripts/import-negitaku.ts`（使い方はファイル先頭）。まずドライラン、警告が無ければ `--write`。
5. 結果のニュースは試合データと食い違わないように書く。

## 出典のルール
- VLR.gg・Liquipedia は**自動・定期の取得をしない**（利用規約）。運営者が頼んだときだけ手動で、3 秒以上あけて取る。
- 架空の試合データを公開しない。テストは架空のチームで。
- ニュース: です・ます調。要約 2〜3 文、本文 1〜3 段落、予想は書かない。公式発表は published / confirmed、報道だけなら draft / reported。

## してはいけないこと
- 秘密の値（キー・トークン）をチャットに貼らせない・コミットしない。
- 運営者のメールアドレスを外部へのリクエストに入れない。
- コミットや PR に AI のモデル名を書かない。
