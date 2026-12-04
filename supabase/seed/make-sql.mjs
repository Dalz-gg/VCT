// data/*.json を Supabase の SQL Editor に貼れる SQL に変換します(キー不要)。
// 使い方: node seed/make-sql.mjs  → seed/seed.sql を出力
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const here = path.dirname(new URL(import.meta.url).pathname);
const tmp = path.join(os.tmpdir(), `vct-seed-${process.pid}.json`);
execFileSync(process.execPath, [path.join(here, 'seed.mjs'), '--dry-run', '--emit-json', tmp], { stdio: 'ignore' });
const rows = JSON.parse(fs.readFileSync(tmp, 'utf8'));
fs.unlinkSync(tmp);
const tag = '$vctseed$';
const block = (table, conflict, list) => {
  const cols = Object.keys(list[0]);
  const json = JSON.stringify(list);
  if (json.includes(tag)) throw new Error('dollar tag collision');
  const upd = cols.filter((c) => c !== conflict).map((c) => `${c} = excluded.${c}`).join(', ');
  return `insert into public.${table} (${cols.join(', ')})\nselect ${cols.join(', ')} from jsonb_populate_recordset(null::public.${table}, ${tag}${json}${tag}::jsonb)\non conflict (${conflict}) do update set ${upd};\n`;
};
const out = [
  '-- 自動生成: node seed/make-sql.mjs (data/ から作成)。SQL Editor に貼って Run。何度実行しても同じ結果になります。',
  '-- 注意: DB 上で編集した記事・チームは data/ の内容で上書きされます。',
  'begin;',
  block('teams', 'slug', rows.teams),
  block('news', 'id', rows.news),
  block('x_posts', 'url', rows.x_posts),
  'commit;',
  `select (select count(*) from public.teams) as teams, (select count(*) from public.news) as news, (select count(*) from public.x_posts) as x_posts;`,
].join('\n');
fs.writeFileSync(path.join(here, 'seed.sql'), out);
console.log(`wrote seed/seed.sql (${(out.length / 1024).toFixed(0)} KB): teams ${rows.teams.length}, news ${rows.news.length}, x_posts ${rows.x_posts.length}`);
