# blog

[ねこさんのぶろぐ](https://blog.neko3cs.net) のソースコードです。

はてなブログPro から、URL を変えずに Cloudflare へ移行する作業を進めています。経緯と手順は [docs/migration-plan.md](docs/migration-plan.md) にまとめています。

## 技術構成

- [Analog](https://analogjs.org)（Angular 22）による静的サイト生成
- Tailwind CSS 4（デザインはポートフォリオサイトと共通）
- Cloudflare Workers（Static Assets）で配信

## リポジトリの構成

pnpm のワークスペース（モノレポ）で、ブログ本体を `apps/` の下に置いています。

```
.
├── apps/
│   └── blog/       ブログ本体（src, content, public, scripts, migration, wrangler.jsonc …）
├── docs/
├── AGENTS.md       記事を書くときの決まり（エージェント向け）
└── pnpm-workspace.yaml
```

ルートにないスクリプトは、`pnpm --filter blog <スクリプト>` で実行します。

## 開発

```bash
pnpm install
```

```bash
pnpm dev
```

## コードの検査と整形

リポジトリのルートで実行します。

| コマンド | 内容 |
| --- | --- |
| `pnpm lint` | Oxlint で `apps/blog/src/`、`apps/blog/scripts/`、`apps/blog/vite.config.ts` の TypeScript と JavaScript を検査します。警告が1件でもあれば失敗します。 |
| `pnpm lint:posts` | 新規・更新記事の全文を Zenn と同じルールで textlint、markdownlint の順に検査します。 |
| `pnpm textlint` / `pnpm markdownlint` | 同じ対象に片方の検査だけを実行します。 |
| `pnpm format:check` | Oxfmt でアプリ、スクリプト、設定ファイル、GitHub Actions の書式を確認します。 |
| `pnpm format` | 同じ範囲を Oxfmt で整形します。 |

記事の検査対象は `apps/blog/content/entry/` 以下の Markdown です。手元では `origin/main`（なければ `main`）との分岐点からの変更に、未コミット・未追跡の記事も含めます。PR ではマージ先との差分、`main` へのプッシュではプッシュ前との差分を検査します。手動デプロイでは本文の差分検査を省略します。変更のない記事や削除した記事は対象外です。

Oxfmt は記事やリンクカード（`apps/blog/content/`）、公開ファイル（`apps/blog/public/`）、移行用データ、Markdown、ロックファイルを整形しません。除外設定は `.oxfmtrc.json` と `.gitignore` を参照してください。

Angular のインラインテンプレートは空白の変更が表示に影響することがあるため、埋め込み言語の整形を無効にしています。Oxlint の検査対象は TypeScript と JavaScript です。テンプレートを変更したときはビルドと画面表示も確認してください。

## ビルドと確認

Cloudflare と同じ配信ルールで確認するときは、ビルドしてから wrangler で配信します。

```bash
pnpm preview
```

`http://localhost:8787/entry/how-to-disconnect-sql-server-db-connection` で記事ページを確認できます。

## デプロイ

`main` に PR をマージすると、GitHub Actions（`.github/workflows/deploy.yml`）がビルドして Cloudflare Workers にデプロイします。Pull request では、Lint、書式、記事の frontmatter を検査してビルドまで実行します。手動で動かすときは、GitHub の Actions 画面から `Deploy` の「Run workflow」を実行します。

デプロイには、リポジトリの Secrets に次の2つが必要です。

| Secret | 内容 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Workers の編集権限だけを付けた API トークン（Cloudflare の「API トークン」で、テンプレート「Edit Cloudflare Workers」から作る） |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare のアカウント ID（Workers & Pages の画面の右側に出る） |

```bash
gh secret set CLOUDFLARE_API_TOKEN
gh secret set CLOUDFLARE_ACCOUNT_ID
```

手元から直接デプロイするときは、`pnpm build && pnpm --filter blog exec wrangler deploy` を実行します。

## 失ったときの作り直し（復旧）

`main` のルールセットは、Terraform（`terraform/`）で管理しています。Worker とカスタムドメインは Wrangler（`apps/blog/wrangler.jsonc`）の担当で、ゾーン共通の設定は、このリポジトリの対象外です。設定を失ったときの、戻し方と作り直す手順は [docs/recovery.md](docs/recovery.md) にまとめています。Secrets の値は読み出せないので、パスワードマネージャーに入れておきます。

## 記事を書く

記事は、エージェント（Claude Code など）と一緒に Markdown で書き、PR で公開します。置き場所、frontmatter、画像、埋め込み、リンクカード、下書きなどの決まりは、[AGENTS.md](AGENTS.md) にまとめています。人が手で書くときも、同じ決まりに従います。

- 記事は `apps/blog/content/entry/<スラッグ>.md` に置き、ファイルのパスが記事の URL のパスになります。
- `main` は全員 PR 必須です。ブランチで書いて PR を作り、検査（`pnpm lint`、`pnpm format:check`、`pnpm lint:posts`、`pnpm check:frontmatter`）とビルドが通ってからマージします。マージすると、1〜2分で公開されます。
- `apps/blog/public/_redirects` は消さないでください。はてなブログ時代の日付形式の URL を、今の URL へ 301 で転送しています。

以前あった管理画面（Sveltia CMS、Issue #20）は、Issue #36 で取り除きました。

## 移行用のスクリプト

| コマンド | 内容 |
| --- | --- |
| `pnpm --filter blog import:hatena` | はてなブログの公開ページから全記事を取り込み、`apps/blog/content/entry/` に Markdown で書き出す。画像も `apps/blog/public/images/` にダウンロードする |
| `pnpm --filter blog baseline` | はてなブログの全URLのステータス・title・canonical を `apps/blog/migration/baseline.csv` に記録する |
| `pnpm --filter blog check:urls <URL>` | 記録した全URLを新サイトに問い合わせ、はてなと同じ title・canonical で返るかを確認する |
| `pnpm --filter blog check:content` | ビルドした記事の本文に、はてなの本文の文がすべて含まれているかを確認する |
| `pnpm --filter blog fetch:link-cards` | リンクカードに出すリンク先の情報を取得し、`apps/blog/content/link-cards.json` に保存する。`--refresh` で取得し直す |

```bash
pnpm preview
```

```bash
pnpm --filter blog check:urls http://localhost:8787
```
