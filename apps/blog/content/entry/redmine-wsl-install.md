---
Title: 無料でMS Projectっぽく使いたくて、WSL(Fedora)にRedmineを立てた話
Category:
- Redmine
- WSL
- Ruby
Date: 2026-08-04T15:12:31+09:00
URL: https://blog.neko3cs.net/entry/redmine-wsl-install
---

## はじめに

仕事でMS Projectを使ってガントチャートで進捗管理していたのですが、予算の都合でライセンスをもらえなくなってしまいました。とはいえガントチャートで進捗を見る感覚に慣れてしまっていたので、仕事のプロジェクト管理に使える、MS Project以外のちゃんとしたツールが欲しくなりました。

イメージとしてはMS Projectのような、ガントチャートでガッと進捗を見渡せるやつです。管理対象はチームのプロジェクトですが、チケットの登録・更新はメンバーにヒアリングしながら自分一人でやる運用です（MS Projectのときもそうでした）。なので、みんなでアクセスできる共有サーバーである必要はなく、自分のローカルのWSLに立てるだけで十分です。予算はもう出ないので、条件はシンプルに次の3つでした。

- 会社の費用をかけずに（無料で）使えること
- ガントチャート・複数プロジェクト管理ができること
- SPI/CPIのような出来高管理（EVM）で進捗を定量的に把握できること

いくつか候補を比較した結果、最終的にRedmineをWSL上に自分で構築する方針に落ち着いたので、選定理由と実際の導入手順を残しておきます。

## 検討したツールたち

### Asana

UIがモダンで、タイムライン（ガントチャート相当）も普通に使えます。ただ、SPI/CPIのような出来高管理（EVM）を自動で出してくれる機能は標準搭載されていません。カスタムフィールドの数式機能を使えば自作はできますが、それはBusinessプラン以上が前提です。

無料でガチガチにやりたい今回の用途にはちょっと合いませんでした。

### Backlog

日本製で使い勝手は良いのですが、無料のフリープランだと

- ユーザー数10人まで
- プロジェクト数1つまで
- ガントチャート機能は非対応（有料プランのみ）

という制限があります。ガントチャートが使えない時点で、今回の要件からは外れました。

### Redmine

オープンソースで、ソフトウェア自体は完全無料。しかも

- プロジェクト数は無制限
- サブプロジェクトで階層管理も可能
- ガントチャートも標準搭載

と、機能面での制限がほぼありません。SPI/CPIのようなEVMは標準機能では出せませんが、[redmine_issue_evm](https://github.com/momibun926/redmine_issue_evm)という無料・オープンソースのプラグインを追加すれば、お金をかけずに算出できます。唯一のハードルは「自分でサーバーを立てる必要がある」ことですが、幸いWSLでLinux環境がすぐ使えるので、これはあまり障害になりませんでした。

というわけで、今回はRedmineを選びました。

## 環境

- OS: Windows 11
- WSLディストリビューション: Fedora 43
- データベース: SQLite3（追加のDBサーバー不要な構成にしたかったため）

Fedora 43には標準でRuby 3.4が入っています。これは最新のRedmine 7.0.0の対応Rubyバージョン（3.2/3.3/3.4/4.0）に含まれているため、Rubyのバージョン管理ツールを別途入れる必要はありませんでした。

## 導入手順

### 1. 必要パッケージのインストール

Fedora 43はパッケージ管理が`dnf5`ベースになっていて、旧来の`dnf groupinstall`という1単語コマンドは使えません。`group install`と2単語に分けて、グループIDの`development-tools`を指定する必要がありました。

```shellscript
sudo dnf update -y

# ビルドツール一式(gcc, makeなど)
sudo dnf group install development-tools

# Ruby本体・開発用ヘッダ
sudo dnf install -y ruby ruby-devel

# Redmineのビルドに必要なライブラリ群
sudo dnf install -y sqlite-devel zlib-devel openssl-devel \
  readline-devel libyaml-devel libffi-devel curl-devel \
  redhat-rpm-config

# 日本語フォント(PDF出力用)
sudo dnf install -y ipa-pgothic-fonts

# Bundler
sudo gem install bundler
```

### 2. Redmine本体の取得

公式サイトから最新版のtarballを取ってくるだけです。

```shellscript
cd ~
wget https://www.redmine.org/releases/redmine-7.0.0.tar.gz
tar zxvf redmine-7.0.0.tar.gz
mv redmine-7.0.0 redmine
cd redmine
```

### 3. データベース設定(SQLite3)

`config/database.yml`を用意します。

```shellscript
cp config/database.yml.example config/database.yml
```

デフォルトの`database.yml.example`は、production・development・testの3つとも`adapter: mysql2`になっています。RedmineのGemfileは、この3つすべての`adapter`行を見てインストールするgemを決めます。そのため、production部分だけをsqlite3に書き換えても、development・testに残ったmysql2の記述が拾われて、mysql2のgemまで要求されてしまいます。

今回はproduction環境しか使わないので、development・testのブロックごと削除して、中身をこれだけにします。

```shellscript
cat > config/database.yml << 'EOF'
production:
  adapter: sqlite3
  database: db/redmine.sqlite3
EOF
```

MySQLやPostgreSQLと違って、別途DBサーバーを起動せずに済むのが手軽で良いです。

### 4. Gemのインストール

```shellscript
bundle config set --local without 'development test'
bundle install
```

ここ、実は順番が重要でした。RedmineのGemfileは`config/database.yml`の中身を見て、`adapter`に応じたgem（sqlite3やmysql2など）を動的に組み込む仕組みになっています。なので、`database.yml`を用意する**前に**`bundle install`してしまうと、DBアダプタ用のgemがインストールされません。その状態で後の`rake`コマンドを実行すると、「bundle installし直して」と怒られます。データベース設定 → Gemインストール、の順で進めるのが正解です。

さらにもう1つハマりました。`bundle install`自体は通っても、後続の`rake`コマンドで以下のようなエラーになることがあります。

```text
Your current platform (x86_64-linux) is not included in the lockfile's platforms
```

これは、Redmineのtarballに同梱されている`Gemfile.lock`に、今使っているプラットフォーム（x86_64-linux）の情報が入っていないために起きるエラーです。エラーメッセージの指示通り、以下を実行すれば解決します。

```shellscript
bundle lock --add-platform x86_64-linux
bundle install
```

もう1つ。RedmineのGemfileには、Webサーバー用のgem（Pumaなど）が含まれていません。そのままだと`bin/rails server`が「サーバー用のgemが見つからない」と怒ります。Redmineディレクトリ直下に`Gemfile.local`というファイルを作り、そこに`gem 'puma'`と書いておくと、`bundle install`時に自動で読み込まれます。

```shellscript
echo "gem 'puma'" > Gemfile.local
bundle install
```

### 5. シークレットキーの生成

```shellscript
bundle exec rake generate_secret_token
```

### 6. DBマイグレーション・初期データ投入

```shellscript
RAILS_ENV=production bundle exec rake db:migrate
RAILS_ENV=production bundle exec rake redmine:load_default_data
```

初期データ投入時に言語を聞かれるので、`ja`と入力すると日本語UIになります。

### 7. 動作確認

```shellscript
RAILS_ENV=production bin/rails server -b 0.0.0.0 -p 3000
```

`bundle exec rails server`だと環境によっては`rails`コマンドを認識しないことがあったので、Redmineに同梱されている`bin/rails`を直接使う形にしています。

ブラウザで`http://localhost:3000/`を開いて、Redmineの画面が表示されればOKです。初期ログインは`admin`/`admin`です。初めてログインすると、そのままパスワード変更画面が表示されるので、案内に従って変更してください（デフォルトパスワードのままだと誰でも管理者としてログインできてしまうための仕様です）。

もし`localhost:3000`にアクセスできない場合は、WSL内で`curl http://localhost:3000`を試して、WSL側では繋がっているかを切り分けてみてください。WSL側では繋がるのにWindows側から繋がらない場合、Fedoraで標準有効な`firewalld`がポートを塞いでいることがあります。`sudo systemctl status firewalld`で状態を確認してみると良いです。

### 8. 自動起動の設定

毎回コマンドを打つのは面倒なので、systemdでサービス化しておきます。

```shellscript
sudo tee /etc/systemd/system/redmine.service << 'EOF'
[Unit]
Description=Redmine
After=network.target

[Service]
Type=simple
User=<ユーザー名>
WorkingDirectory=/home/<ユーザー名>/redmine
ExecStart=/home/<ユーザー名>/redmine/bin/rails server -e production -b 0.0.0.0 -p 3000
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now redmine
```

`<ユーザー名>`の部分は、実際のユーザー名に置き換えるのを忘れずに。自分はここをプレースホルダーのまま放置してハマりました。`status=203/EXEC`というエラーで起動に失敗していたら、大体これが原因です。

もう1つ大事な点として、`[Service]`セクションに`User=`を必ず指定してください。これを書かないと、systemdのサービスは**デフォルトでrootユーザーとして動きます**。`bundle install`はsudoなしで実行しているので、gemは自分のユーザーのホームディレクトリ配下にインストールされています。rootにはそのgemが見えないので、「Could not find rails-8.1.3, ...」のようなエラーで起動に失敗します。対話的に`bin/rails server`を実行したときは自分の権限で動くので気づきにくいポイントでした。

```shellscript
sudo systemctl status redmine
journalctl -u redmine -n 50
```

このあたりで状態とログを確認できます。うまく`active (running)`にならない場合は、`sudo systemctl reset-failed redmine`で再起動制限をリセットしてから、もう一度`start`してみてください。

これでWSLを起動すればRedmineも自動で立ち上がるようになりました。ブラウザのブックマークに`localhost:3000`を登録しておけば、体感としてはMS Projectをアプリ感覚で開くのにかなり近づきます。

### 9. redmine_issue_evmプラグインの導入

SPI/CPIを出すために、無料・オープンソースの[redmine_issue_evm](https://github.com/momibun926/redmine_issue_evm)プラグインを入れます。動作要件はRedmine 5.0.0以上なので、今回のRedmine 7.0.0でも問題なく使えます。

```shellscript
cd ~/redmine
git clone https://github.com/momibun926/redmine_issue_evm plugins/redmine_issue_evm
bundle install
RAILS_ENV=production bundle exec rake redmine:plugins:migrate NAME=redmine_issue_evm
```

マイグレーションが終わったら、systemd経由で起動しているRedmineを再起動してプラグインを反映させます。

```shellscript
sudo systemctl restart redmine
```

あとはRedmineにログインして、対象プロジェクトの設定からモジュール「redmine_issue_evm」を有効化し、管理画面でパーミッションを付与します。これで、チケットの開始日・期日・予定工数・作業時間をもとにEVM値（PV/EV/AC）とSPI/CPIがチャートで見られるようになります。

## 注意事項

WSLはログインがないとアイドル状態になり、サービスも起動しない仕様になってます。そのため、Redmineを使うときは事前に手動でWSLを起動しておく必要があります。

最初はタスクスケジューラーで、プログラムに`wsl.exe`、引数に`-d "FedoraLinux-43" --exec sleep infinity`を指定して自動起動を試しました。ですが、`sleep infinity`はexitしないプロセスなので、タスクスケジューラー側のタスクがいつまでも完了せず、うまく機能しませんでした。素直に`wsl -d FedoraLinux-43`などをターミナルから実行して、手動でWSLを起動しておくのが確実です。

## おわりに

「予算をかけず、気軽にガントチャート付きでチームのプロジェクト管理をしたい」という要件なら、WSL + Fedora + Redmine + SQLite3という構成はかなり現実的な選択肢でした。とはいえ、地味なつまずきポイントは結構ありました。dnf5のコマンド差異、database.ymlとGemfileの依存関係、bundlerのプラットフォームロックなどです。ほかにも、secret_key_baseの生成漏れ、Pumaの追加、systemdのプレースホルダー消し忘れがありました。逆に言えば、この通りに進めれば、同じところで詰まらずに済むはずです。

今後は実際にタスクを積んでみて、運用面で困ったところがあれば追記していこうと思います。
