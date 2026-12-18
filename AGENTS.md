# AGENTS.md

[ねこさんのぶろぐ](https://blog.neko3cs.net) のリポジトリで作業するエージェント向けの決まりです。記事は、エージェントと一緒に Markdown で書き、PR で公開します（管理画面はありません。Issue #36）。

リポジトリの構成、開発とデプロイ、復旧の手順は [README.md](README.md) と [docs/](docs/) にあります。

## 公開までの流れ

1. `main` から作業用のブランチを切る。`main` には直接 push できない（ルールセットで、全員 PR 必須）。
2. 記事を書く（下の決まりに従う）。
3. コミットする前に、リポジトリのルートで `pnpm check:frontmatter` を実行し、通ることを確かめる。見た目を確かめるときは `pnpm dev`（記事は `http://localhost:5173/entry/<スラッグ>`）。
4. push して PR を作る。PR でも検査とビルドが走る（`.github/workflows/deploy.yml`）。通らない PR はマージしない。
5. マージすると、自動でデプロイされ、1〜2分で公開される。マージは、ユーザーが確かめてから行う。

コミットメッセージは、これまでの形（`feat: …`、`docs: …` のように、種類のあとに日本語）に合わせる。記事は `post: 記事を追加する（<スラッグ>）`、`post: 記事を更新する（<スラッグ>）` とする。

## 記事のファイル

記事は `apps/blog/content/entry/<スラッグ>.md` に置く。ファイルのパスが、そのまま記事の URL のパスになる。

| 記事の URL | ファイル |
| --- | --- |
| `https://blog.neko3cs.net/entry/how-to-disconnect-sql-server-db-connection` | `apps/blog/content/entry/how-to-disconnect-sql-server-db-connection.md` |

- スラッグは、英小文字・数字・ハイフン（ドットも使える）。記事の内容が分かる短い英語にする。
- **公開したあとは、スラッグ（ファイル名）を変えない。** URL が変わり、外からのリンクと検索の評価が切れる。
- `apps/blog/src/content/` には置かない。Analog が Markdown を自動でルートとして登録し、記事ページより優先されてしまう。
- `apps/blog/public/_redirects` は消さない。はてなブログ時代の日付形式の URL（`/entry/2020/03/30/002449`）を、今の URL へ 301 で転送している。

## frontmatter

```yaml
---
Title: 記事のタイトル
Category:
- 備忘録
- C#
Date: 2026-12-18T21:00:00+09:00
URL: https://blog.neko3cs.net/entry/<スラッグ>
Draft: true
---
```

| キー | 必須 | 内容 |
| --- | --- | --- |
| `Title` | ○ | 記事のタイトル。ページの `<h1>` になる |
| `Category` | | カテゴリの一覧。空でない文字の配列にする。なければキーごと書かない |
| `Date` | ○ | 公開日時。`+09:00` を付けた ISO 8601 で書く。一覧とフィードの並び順に使う |
| `URL` | ○ | `https://blog.neko3cs.net/entry/` にスラッグを足したもの。ファイルの場所と一致させる |
| `Draft` | | `true` のあいだは公開されない。公開するときは、キーごと消す |

キーは大文字始まりのまま書く（はてなブログの blogsync の形式。`apps/blog/src/app/entry-attributes.ts`）。

### カテゴリ

新しく作らず、できるだけ今あるカテゴリから選ぶ（表記の揺れを防ぐため）。今あるカテゴリは、次で一覧できる。新しいカテゴリが要るときは、ユーザーに確かめる。

```bash
pnpm --filter blog exec node -e "const fm=require('front-matter'),fs=require('fs'),c={};for(const f of fs.readdirSync('content/entry'))for(const x of fm(fs.readFileSync('content/entry/'+f,'utf8')).attributes.Category??[])c[x]=(c[x]??0)+1;console.log(Object.entries(c).sort((a,b)=>b[1]-a[1]).map(e=>e[1]+' '+e[0]).join('\\n'))"
```

## 本文

- 見出しは `##` から始める。`#` は記事タイトルに使われる（`check:frontmatter` が、公開する記事で確かめる）。
- コードブロックには、言語を付ける（` ```csharp ` など）。Shiki で色が付く。使える言語は `apps/blog/vite.config.ts` の `additionalLangs` に並べたものだけ。ほかの言語を使うときは、そこに足す。
- 文体は、既存の記事に合わせる。ユーザーの言葉や経験を、勝手に作らない。分からないことは、ユーザーに聞く。

### 画像

`apps/blog/public/images/<日付>/` に置き、本文からは `/images/<日付>/<ファイル名>` で参照する。`<日付>` は `20261218` のような8桁にする。

```markdown
![画面の説明](/images/20261218/settings.png)
```

### 埋め込み

YouTube・SlideShare・Speaker Deck は、各サービスの「埋め込む」でコピーした `<iframe>` の HTML を、Markdown にそのまま貼る。スマホでは画面幅に縮み、YouTube は 16:9 の比率を保つ。

### リンクカード

段落にリンクを1つだけ置くと、リンク先のタイトル・説明・ドメインを並べたカードで表示される。カードのタイトルには、リンクの文字が使われる。

```markdown
[GitHub - neko3cs/PSSQLBulkCopy](https://github.com/neko3cs/PSSQLBulkCopy)
```

リンク先の情報は `apps/blog/content/link-cards.json` に保存してあり、ビルドではリンク先にアクセスしない。新しい外部リンクを書いたら、次のコマンドで情報を取得し、更新された `link-cards.json` も一緒にコミットする（hatenablog-parts.com から取る）。

```bash
pnpm --filter blog fetch:link-cards
```

取得できなかったリンクは、普通のリンクのまま表示される。このサイトの記事へのリンク（`/entry/…`）は、取得しなくてもカードになる。

### X の投稿

X の投稿の「埋め込む」でコピーした `<blockquote>` を、Markdown の引用にして貼る。最後の段落を「— 名前 (@ID) [日付](投稿のURL)」にすると、カードで表示される。X の JavaScript は読み込まない。

```markdown
> 投稿の文章
>
> — ねこ (@neko3cs) [2019年4月10日](https://twitter.com/neko3cs/status/1115953437726740481)
```

## 下書き

- 書きかけの記事は `Draft: true` を付けて置く。サイトにも、sitemap にも、フィードにも出ない。`Date` と `URL` は、下書きでも入れる。
- 下書きの本文・タイトル・URL は、ビルドの出力に含まれない（`apps/blog/src/server/exclude-drafts.ts`）。ただし、**ファイル名（スラッグ）は出力の JavaScript に残る。** 公開前に知られたくない内容は、スラッグに入れない。
- 公開するときは `Draft: true` を消し、`Date` を公開する日時に直す。
- 下書きのまま PR をマージしてもよい（公開されない）。
