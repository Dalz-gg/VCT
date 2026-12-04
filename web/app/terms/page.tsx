import type { Metadata } from 'next';
import Link from 'next/link';
import { Contact, LegalPage } from '@/components/legal/LegalPage';
import { DISCLAIMER } from '@/lib/site';

export const metadata: Metadata = { title: '利用規約・コメントのルール', description: 'VCT FAN の利用規約と、コメント欄のルール。' };

export default function TermsPage() {
  return (
    <LegalPage path="/terms" en="Terms" title="利用規約・コメントのルール" updated="2026年12月4日">
      <p className="lead">VCT FAN は、VALORANT の世界大会 VCT を紹介する個人の非公式ファンサイトです。</p>

      <h2>非公式のサイトです</h2>
      <p>{DISCLAIMER}</p>

      <h2>情報について</h2>
      <p>できるだけ公式の発表を確認して書いていますが、内容の正しさは保証できません。報道ベースや未確定の情報には印を付けています。出典は各ページ下の「出典・確認状況」にあります。</p>

      <h2 id="comments">コメントのルール</h2>
      <p>だれでも気持ちよく使えるように、次のことはしないでください。</p>
      <ul>
        <li>選手・チーム・関係者・ほかの利用者への誹謗中傷、差別、脅し</li>
        <li>個人情報(本名・住所・連絡先など)の書き込み</li>
        <li>宣伝・スパム、同じ内容の連続投稿、記事と関係のない書き込み</li>
        <li>ほかの人や公式アカウントへのなりすまし</li>
        <li>法律に反する内容、わいせつな内容</li>
      </ul>
      <p>コメントは1000文字まで、名前は20文字まで、リンクは3つまでです。一部の言葉は使えません。短い時間に続けて投稿することもできません。</p>
      <p>通報が一定数集まったコメントは自動で非表示になり、運営者が確認します。ルールに反するコメントは、予告なく非表示・削除し、一時的に投稿できなくすることがあります。</p>
      <p>投稿したコメントの削除を希望するときは、<Contact />でお知らせください。情報の扱いは<Link href="/privacy">プライバシーポリシー</Link>をご覧ください。</p>

      <h2>画像・引用</h2>
      <p>写真や図の出典・ライセンスは、各ページ下の「画像クレジット」にあります。X の投稿は、公式の埋め込み機能で表示しています。</p>

      <h2>免責</h2>
      <p>本サイトの利用によって生じた損害について、運営者は責任を負いません。サイトの内容や機能は、予告なく変更・終了することがあります。</p>
    </LegalPage>
  );
}
