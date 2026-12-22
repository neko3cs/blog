---
Title: git 入門 〜導入編〜
Category:
- git
- 迷える子羊
Date: 2019-10-18T08:42:50+09:00
URL: https://blog.neko3cs.net/entry/git-introduction-setup
---

git入門の2章、導入編に入りたいと思います。

本章ではgitを使うにあたっての事前準備の仕方を説明します。

前章はこちらになります。

[git 入門 〜紹介編〜 - ねこさんのぶろぐ](/entry/git-introduction-overview)

## 導入手順

基本的に以下の手順でgitがすぐに使える様になると思います。

1. GitHubにアカウントを作成する
2. gitをインストールする
3. gitとGitHubの通信設定をする

### GitHub にアカウントを作成する

gitを最大限に利用するためにはリモートリポジトリが必要です。

リモートリポジトリとはチームで同じソースコードへアクセス出来る様に集中管理しているリポジトリです。 ソースコードはリポジトリという単位で変更履歴が管理されます。

gitのリモートリポジトリを作るにはgitサーバと呼ばれる専用のサーバを立てる必要があります。通常はGitHubというgitサーバやその他変更履歴管理・チーム開発に関するサービスを提供するWebサービスを利用します。

GitHubアカウント作成の詳細な手順は省略しますが、 以下のリンクからGitHubサイトへアクセスし、 **Sign up** のボタンからアカウントが作成できます。

[GitHub · Change is constant. GitHub keeps you ahead.](https://github.com/)

### git をインストールする

gitは通常CLIによるコマンド操作で使用します。 gitコマンドを使用するにはgitがインストールされている必要があります。

Windowsであれば[Git for Windows](https://gitforwindows.org/) 、 macOSであれば[Homebrew](https://brew.sh/index_ja)から`brew install git`でインストールします。

正常にインストールされているかどうかはmacOSであればターミナルを、 WindowsであればWindows PowerShellを開いて以下のコマンドを実行してみてください。

```text
git --version
```

以下の様な結果が表示されていればインストール成功です。（バージョンの値はインストールした時期によって変わります）

![インストールしたGitのバージョン](/images/20191016/20191016013907.png)

gitのインストールが済んだらgitにユーザ名とメールアドレスを設定しておきます。 ここでのユーザ名、メールアドレスはコミット時に誰のコミットかを識別するために使われます。

普通はGitHubアカウントと同じユーザ名、メールアドレスにしておくかと思われます。

ユーザ名、メールアドレスの設定は以下のコマンドでおこないます。

```text
git config --global user.name "<ユーザ名>"
git config --global user.email "<メールアドレス>"
```

### git と GitHub の通信設定をする

#### HTTPS通信での認証について（2024-3-27 追記）

このセクションの情報は古くなっており、GitHub公式としてもHTTPS通信での認証を推奨しているようです。 HTTPS通信での認証の場合このセクションでの設定は一切必要なく、クローンのためURLをコピーする際にHTTPSを選択してURLをコピーします。

![HTTPSでクローンする場合のURL](/images/20240327/20240327100453.png)

`git clone`した際にユーザー名とパスワードが求められるのでこのタイミングで認証をします。

#### SSH通信での認証について

gitを使ってGitHubのリモートリポジトリにソースコードを上げるにはsshプロトコルによる暗号化通信が一般的 \~です\~ でした。

でも、 gitを使う上で必ずしもsshを理解する必要性はないので以下の手順だけおこなってください。

ターミナル (macOS)/Windows PowerShell (Windows) を開いて以下のコマンドを実行します。

```text
cd ~/.ssh
ssh-keygen -t rsa -b 4096 -C "<gitに登録したメールアドレス>"
```

何か聞かれると思いますが、ひとまずは無視してEnterキーを3回押しましょう。<sup id="fnref-bbfdda45"><a href="#fn-bbfdda45">\*1</a></sup> 以下の様なアスキーアートが表示されたら成功です。

![SSH鍵を生成した際のランダムアート](/images/20191018/20191018050022.png)

上記が成功したら以下のコマンドを使用して暗号化のキー情報をコピーします。

```text
# macOS の場合
$ pbcopy < id_rsa.pub

# Windowsの場合
PS > cat id_rsa.pub | clip
```

次にコピーした暗号化キーをGitHubに登録します。

以下の図の番号順に進んでください。

1. 右上のアイコンをクリック
2. Settingsをクリック
3. SSH and GPG keys
4. New SSH keyをクリック

![GitHubのNew SSH keyボタン](/images/20191018/20191018051825.png)

表示された画面のKey入力欄に`⌘ + V` (macOS)/`Ctrl + V` (Windows) でペーストしましょう。 Titleはわかる名前をつけておけば良いです。

![SSH公開鍵とタイトルの入力欄](/images/20191018/20191018052120.png)

最後に通信確認をします。

もう一度、ターミナル (macOS)/Windows PowerShell (Windows) を開いて以下のコマンドを実行します。 何か聞かれますが、一言で言うと接続してよいかを問われているので`yes`と入力してEnterします。

```text
ssh -T git@github.com
```

以下の様にHiと挨拶されたらOKです！

![SSH接続の成功を示すGitHubの挨拶](/images/20191018/20191018052757.png)

## まとめ

本章ではgitを使える様にするための導入手順について説明しました。

以下が手順のまとめです。

1. GitHubのアカウントを作成する
2. gitをインストールし、アカウント設定をおこなう
3. gitとGitHub間の暗号化通信の鍵をGitHubに登録する

次の章は以下になります。

[git 入門 〜基本利用編〜 - ねこさんのぶろぐ](/entry/git-introduction-basic-usage)

---

<span id="fn-bbfdda45"></span>[*1](#fnref-bbfdda45): 聞かれている内容はパスフレーズの設定です。セキュリティを向上させたいのであれば、パスフレーズを考えて入力してください。
