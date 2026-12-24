---
Title: Windowsでsudoのように使える「gsudo」のインストールと使い方
Date: 2020-07-23T16:12:55+09:00
URL: https://blog.neko3cs.net/entry/gsudo-sudo-for-windows
---

Linuxに慣れている人は、Windowsでも`sudo`みたいに、このコマンドだけ管理者権限で実行したいと思ったことはないでしょうか？

私はあります。

例えば、[Chocolatey](https://chocolatey.org/)でアプリをインストールしようとしたら管理者権限が必要で、一々PowerShellを開き直すとか...。

そんな不満をTwitterにぶちまけていたら神ツールを紹介してくれる人が現れました。

> 何がいけないって windows に sudo コマンドがないのがいけないんだと思います。  
>
> あるけど、面倒くさすぎるでしょ。  
> Start-Process で管理者権限として別プロセスで実行しないといけない。
>
> — 𝓷𝓮𝓴𝓸 (@neko3cs) [2020年7月16日](https://twitter.com/neko3cs/status/1283885090418778113?ref_src=twsrc%5Etfw)

<!-- ここから別の引用 -->

> windowsの標準機能にsudoが加わるまではgsudoが良い感じです  
> Credentials Cache機能がとても便利[https://t.co/LSOAiW2pa8](https://t.co/LSOAiW2pa8)
>
> — lu-anago (@lululu63499233) [2020年7月16日](https://twitter.com/lululu63499233/status/1283906911784460288?ref_src=twsrc%5Etfw)

というわけで、今回は`gsudo`というツールを紹介します。コマンドの頭に`gsudo`を付けるだけで出来るんですね。

[gerardog/gsudo](https://github.com/gerardog/gsudo)

追記：この記事を書いたのは2020年です。Windows 11のバージョン24H2以降では[Windows標準のsudo](https://learn.microsoft.com/ja-jp/windows/advanced-settings/sudo/)も使えるようになりました。

## gsudoのインストール

`gsudo`はScoop、Chocolatey、WinGetのいずれかでインストール出来ます。

**Scoop**

```powershell
PS> scoop install gsudo
```

**Chocolatey**

```powershell
PS> choco install gsudo
PS> refreshenv # パス反映のためのリフレッシュコマンド
```

**WinGet**

```powershell
PS> winget install gerardog.gsudo
```

パッケージマネージャーを使っていない場合は、[GitHubのReleases](https://github.com/gerardog/gsudo/releases/latest)からMSIをダウンロードしてインストール出来ます。

## gsudoの使い方

使い方はとてもシンプルで`sudo`コマンドとほぼ同じです。

`gsudo`だけで実行すると、今開いているウィンドウで管理者権限のシェルが起動します。

```powershell
PS> gsudo
```

![f:id:neko3cs:20200723154443p:plain](/images/20200723/20200723154443.png)

ただし、`gsudo`はUACのダイアログが表示されます。

これが、`gsudo`の由来かもしれません。（GUI sudo？）

![f:id:neko3cs:20200723154527j:plain](/images/20200723/20200723154527.jpg)

また、管理者権限から抜けたい場合は以下のコマンドで抜けます。

```powershell
PS> exit
```

![f:id:neko3cs:20200723154728p:plain](/images/20200723/20200723154728.png)

冒頭のChocolateyの例だと、インストールするときだけ管理者権限が欲しいので、こんな感じでコマンドの頭に`gsudo`を付ければ済みます。

```powershell
PS> gsudo choco install git
```

詳細な使い方は公式ドキュメントが丁寧なので分かりやすいです。

[gerardog / gsudo - usage](https://github.com/gerardog/gsudo#usage)
