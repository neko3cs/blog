# 失ったときの作り直し（復旧）の手順書

Cloudflare や GitHub の設定を失ったとき（誤って消した、アカウントの問題、別のアカウントで作り直すなど）に、この手順書を見て元の環境を作り直すためのものです（Issue #24、#30）。

調査から復旧まで、Claude などのエージェントに任せることを想定しています。`terraform apply` と `wrangler deploy` を軸に、コマンドで再現できるようにしています。値を入力する操作（シークレット、2段階認証、ログイン、トークンの発行）は、人が行います（7）。

## 1. 責務の境界

このリポジトリで IaC（Terraform）が管理するのは、**GitHub の `main` ブランチ保護ルールセットだけ**です。ほかは、次のように分けます。

| 範囲 | 管理するもの | 管理の場所 | 復旧の手順 |
| --- | --- | --- | --- |
| Wrangler | `blog.neko3cs.net` の Worker、Static Assets、カスタムドメイン、カスタムドメインに伴って自動で作られる DNS のレコード | `apps/blog/wrangler.jsonc` | 5 |
| Terraform | `neko3cs/blog` の `main` のルールセット（`Protect main branch`） | `terraform/` | 4 |
| このリポジトリの対象外 | `neko3cs.net` のゾーン共通の設定、ルートの TXT レコード、リダイレクトのルール（ルート・`www` から `portfolio` へ）、`portfolio.neko3cs.net` | `neko3cs/portfolio-site` 側など | そちらの手順に従う。**ここでは作らない・上書きしない** |
| 人が行う | ドメインの登録先（レジストラ）、アカウントのログインと2段階認証、トークンの発行と失効、GitHub の Secrets の値 | 手作業 | 7 |

二重に管理して上書きし合わないよう、Terraform に Cloudflare のプロバイダは入れていません。

### Git にあるもの、ないもの

| もの | 置き場所 | 失ったとき |
| --- | --- | --- |
| 記事、画像、サイトのコード | Git | `git clone` で戻る |
| Worker の設定（`apps/*/wrangler.jsonc`）、デプロイの手順（`.github/workflows/deploy.yml`）、Terraform の定義（`terraform/`） | Git | 同上 |
| 動いている Worker のバージョン | Cloudflare | バージョン履歴から戻せる（3.2） |
| Terraform の State | Cloudflare R2（`blog/terraform.tfstate`） | 4.4 の取り込みで作り直せる |
| `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID` | GitHub の Secrets | 値は読み出せない。作り直して登録し直す（5.2） |

### シークレットの値の保管

読み出せない値は、パスワードマネージャーに入れておきます。値そのものは、リポジトリに置きません。

- ドメイン `neko3cs.net` の登録先（レジストラ）と、そのログイン情報
- Cloudflare と GitHub のアカウントの、2段階認証のバックアップコード
- Cloudflare のアカウント ID（秘密ではないが、控えておく）

トークン（R2、GitHub、デプロイ用）は、**永続的には保管しません**。作業のたびに発行して、終わったら失効させます（6）。

## 2. 前提

### 2.1 ツール

- `terraform` 1.10 以上
- `pnpm`（pnpm 11、Node 26。`.github/workflows/deploy.yml` と同じ）。リポジトリを clone して、ルートで `pnpm install` する
- `wrangler`（`pnpm --filter blog exec wrangler` で、リポジトリのものを使う）
- `gh`（GitHub CLI。Secrets の登録に使う。`gh auth login` でログインしておく）

### 2.2 State の置き場（R2 バケット）の準備（初回のみ）

State は Cloudflare R2 に置きます。バケットが残っていれば、この節は飛ばします。

1. Cloudflare のダッシュボード → R2 → Create bucket で、`neko3cs-terraform-state` を作る
2. 公開アクセスは有効にしない

バケットごと失った場合は、同じ名前で作り直し、4.4 で既存のルールセットを取り込みます。

## 3. 戻し方（作り直さずに戻せるもの）

### 3.1 誤った記事の公開を戻す

記事は、PR のマージで `main` に入ります。戻すときは、そのマージを `git revert` します。`main` は全員 PR 必須なので、ブランチに push して PR を作ります。GitHub の PR の画面の「Revert」ボタンでも、同じ PR を作れます。

```bash
git switch -c revert-<内容> origin/main
git revert -m 1 <マージコミットのハッシュ>
git push -u origin revert-<内容>
```

PR をマージすると、自動でデプロイされます（1〜2分）。

### 3.2 デプロイした Worker の動作を戻す

どちらかの方法で、1つ前のバージョンに戻せます。

- **Cloudflare のダッシュボード:** Workers & Pages → 対象の Worker → デプロイメント → 戻したいバージョンの「…」→ ロールバック
- **wrangler:** リポジトリのルートで実行します。

  ```bash
  pnpm --filter blog exec wrangler deployments list
  pnpm --filter blog exec wrangler rollback
  ```

  `wrangler rollback` に、バージョンの ID を渡すと、そのバージョンに戻せます。手元から実行するときは、`wrangler login` か、`CLOUDFLARE_API_TOKEN` と `CLOUDFLARE_ACCOUNT_ID` の環境変数が必要です。

**注意:** ロールバックしても、Git の `main` は変わりません。次に `main` へ push すると、また壊れた版がデプロイされます。原因のコミットを `git revert` して、`main` と Worker をそろえてください。

## 4. Terraform で `main` のルールセットを復旧する

### 4.1 トークンを発行する（人が行う）

作業のたびに、最小の権限で発行します。終わったら、6 で失効させます。

**Cloudflare R2 の S3 互換 API トークン**（State の読み書き用）

1. Cloudflare のダッシュボード → R2 → Manage API tokens → Create API token
2. Permissions: Object Read & Write
3. 対象: `neko3cs-terraform-state` のバケットだけ（All buckets にしない）
4. 表示された Access Key ID と Secret Access Key を控える（表示されるのは1回だけ）

**GitHub の Fine-grained personal access token**（ルールセットの作成用）

1. GitHub の Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token
2. Repository access: Only select repositories → `neko3cs/blog` だけ
3. Repository permissions: `Administration: Read and write`（そのほかは付けない）
4. 有効期限は、短く（作業の日だけ）する

### 4.2 環境変数と `backend.hcl`

トークンの値は、シェルの環境変数で渡します。ファイルには書きません。履歴に残さないよう、値は対話で入力します。

```bash
read -rs AWS_ACCESS_KEY_ID && export AWS_ACCESS_KEY_ID
read -rs AWS_SECRET_ACCESS_KEY && export AWS_SECRET_ACCESS_KEY
read -rs GITHUB_TOKEN && export GITHUB_TOKEN
```

`terraform/backend.hcl` を、テンプレートから作ります（git 管理外です）。`<CLOUDFLARE_ACCOUNT_ID>` は、Cloudflare のアカウント ID に置き換えます。

```bash
cp terraform/backend.hcl.example terraform/backend.hcl
# bucket と endpoints の <CLOUDFLARE_ACCOUNT_ID> を編集する
```

### 4.3 初期化・確認・適用

ルールセットを失っているときは、そのまま作ります。

```bash
terraform -chdir=terraform init -backend-config=backend.hcl
terraform -chdir=terraform plan
terraform -chdir=terraform apply
```

`plan` の差分が、`github_repository_ruleset.main` の作成（または意図した変更）だけであることを確かめてから `apply` します。`apply` は、ユーザーの確認を取ってから実行します。

### 4.4 すでにあるルールセットを取り込む

State を失ったが、GitHub にはルールセットが残っているとき（`apply` すると、同名のルールセットができて衝突する）は、先に取り込みます。ID は、次で確かめます。

```bash
gh api repos/neko3cs/blog/rulesets --jq '.[] | {id, name}'
terraform -chdir=terraform import github_repository_ruleset.main blog:<RULESET_ID>
terraform -chdir=terraform plan
```

取り込んだあとの `plan` に差分が出なければ、GitHub 上の設定と `terraform/github_ruleset.tf` が一致しています。差分があれば、Git の定義を正として、`apply` で合わせます。

### 4.5 ルールセットの内容

`main` を「PR 必須・削除と強制 push の禁止」にします。例外（Bypass list）は置かず、管理者も PR を経由します。記事も、ビルドと `check:frontmatter` が通ってからマージするためです。

- `Protect main branch`、Enforcement: active、対象は既定のブランチ（`~DEFAULT_BRANCH`）
- 削除の禁止（`deletion`）、強制 push の禁止（`non_fast_forward`）
- PR 必須（承認の数は 0。マージの方法は Merge だけ）

画面で作るときは、GitHub の Settings → Rules → Rulesets → New branch ruleset で、上の内容にします。

## 5. Workers（`blog.neko3cs.net`）を復旧する

### 5.1 Cloudflare にサイトを入れる

`neko3cs.net` のゾーンが Cloudflare に残っていれば、この節は飛ばします。ゾーンの追加と、ネームサーバーの設定は、人が行います（7）。ゾーン共通の設定は、このリポジトリの対象外です（1）。

### 5.2 デプロイ用のトークンと Secrets

GitHub Actions が Worker をデプロイするためのトークンです。これは Secrets に入れて使うので、作業後の失効の対象ではありません（失われたら作り直します）。

1. Cloudflare のダッシュボード → My Profile → API Tokens → Create Token
2. テンプレート「Edit Cloudflare Workers」を選ぶ
3. **権限を絞る。** Account Resources は `neko3cs` のアカウントだけ、Zone Resources は `neko3cs.net` だけにする。User の権限は付けない（デプロイが通らなければ、エラーに出る権限だけを足す）
4. 作ったトークンを、リポジトリのルートで Secrets に登録する。コマンドの実行中に、値を入力する

```bash
gh secret set CLOUDFLARE_API_TOKEN
gh secret set CLOUDFLARE_ACCOUNT_ID
```

アカウント ID は、ダッシュボードの Workers & Pages の画面の右側に出ます。

### 5.3 デプロイ

同じ名前の DNS レコードがない状態で `wrangler deploy` を実行すると、カスタムドメインの DNS レコードが自動で作られます（`apps/blog/wrangler.jsonc` の `routes`）。`hatenablog.com` を向いた CNAME は作りません。

```bash
pnpm install
pnpm build
CLOUDFLARE_API_TOKEN=<トークン> CLOUDFLARE_ACCOUNT_ID=<アカウントID> pnpm --filter blog exec wrangler deploy
```

GitHub の Actions → Deploy → Run workflow で実行してもかまいません（Secrets の登録が先に要ります）。別のアカウントで作り直すときは、デプロイが失敗したら、ダッシュボードの Workers & Pages で `workers.dev` のサブドメインを登録します（`apps/blog/wrangler.jsonc` は `workers_dev: false` なので、要るかは未確認です）。

### 5.4 別のアカウントで作り直すときに書き換える場所

| 変わるもの | 書き換える場所 |
| --- | --- |
| GitHub のオーナー | `terraform/providers.tf` の `owner`、`terraform/github_ruleset.tf` の `repository` |
| ブログのドメイン（`blog.neko3cs.net`） | `apps/blog/wrangler.jsonc` の `routes` |

### 5.5 作り直したあとの確認

1. **デプロイが成功する。** GitHub の Actions → Deploy → Run workflow で実行し、すべてのステップが緑になる
2. **全 URL が元どおりに返る。** `blog.neko3cs.net` に対して、はてなブログ時代の全 URL（`apps/blog/migration/baseline.csv`）を確かめる。

   ```bash
   pnpm --filter blog check:urls https://blog.neko3cs.net
   ```

3. **`main` のルールセット。** `main` への直接の push（管理者からも）、強制 push、削除が止まること。PR からのマージは通ること

## 6. 作業完了後の後片付け

発行したトークンは、作業が終わったらすぐに失効させます。

1. **R2 の API トークンを削除する。** Cloudflare のダッシュボード → R2 → Manage API tokens → 該当のトークン → Delete（Revoke）
2. **GitHub の PAT を削除する。** GitHub の Settings → Developer settings → Personal access tokens → Fine-grained tokens → 該当のトークン → Delete
3. **シェルの環境変数を消す。**

   ```bash
   unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY GITHUB_TOKEN CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID
   rm -f terraform/backend.hcl
   ```

   `terraform/backend.hcl` には秘密の値は入っていませんが、アカウント ID が入っているので、不要なら消します。

## 7. 人が行う範囲

エージェントは代行できないので、人が行います。

- ドメインの登録先（レジストラ）での、ネームサーバーの設定
- Cloudflare への `neko3cs.net` の追加（Add a domain）
- Cloudflare と GitHub のログイン、2段階認証
- R2 の API トークン、GitHub の PAT、デプロイ用の API トークンの発行と失効
- GitHub の Secrets（`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`）の値の入力
- `neko3cs/portfolio-site` 側が管理する設定（ゾーン共通の設定、リダイレクトのルール、`portfolio.neko3cs.net` など）の復旧
