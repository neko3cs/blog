---
Title: ViteでChrome・Edge拡張機能を作る｜WXTでビルドからZIP化まで
Category:
- Vite
- TypeScript
- ブラウザ拡張機能
Date: 2026-12-07T16:32:05+09:00
URL: https://blog.neko3cs.net/entry/vite-wxt-chrome-edge-extension
---

## はじめに

今回は、WXTを使ってChromeとEdgeで動く拡張機能を作ってみます。`example.com`のHTMLに属性を1つ付けるだけのサンプルですが、ビルドしてブラウザーに読み込むところからZIPにするところまで試せます。

WXTは内部でViteを使っている拡張機能向けのフレームワークです。どのページでどのスクリプトを動かすかを書いておくと、ビルド時に`manifest.json`まで作ってくれます。今回はTypeScriptでManifest V3の拡張機能を作ります。Viteの設定を追加したいときは`wxt.config.ts`の`vite`に書けます。[WXTのVite設定](https://wxt.dev/guide/essentials/config/vite)

## 1. WXTプロジェクトを作る

まずはWXTのプロジェクトを作ります。手元ではNode.js 26とWXT 0.21系で試しました。

```shellscript
npx wxt@latest init vite-extension-demo --template vanilla --pm npm
cd vite-extension-demo
npm install
```

今回は画面を作らないので、テンプレートは`vanilla`を選びました。初期化すると`entrypoints/`にサンプルが入ります。チームで使う場合は`package-lock.json`もGitに入れておくと、別の環境で`npm ci`したときに同じバージョンが入ります。[WXTのセットアップ手順](https://wxt.dev/guide/installation)

## 2. 対象ページで動くコンテンツスクリプトを書く

`entrypoints/content.ts`を以下に置き換えます。別のテンプレートでこのファイルがない場合は、`entrypoints/example.content.ts`として追加できます。

```typescript
export default defineContentScript({
  matches: ['https://example.com/*'],
  main() {
    document.documentElement.dataset.extensionDemo = 'loaded';
  },
});
```

どのページでこのコードを動かすかは`matches`で決まります。今回は`https://example.com/`を開いたときに、`<html>`に`data-extension-demo="loaded"`を付けます。開発者ツールでこの属性を見れば、スクリプトが動いたかどうかが分かります。自分のWebアプリに合わせるときは、ここを書き換えてください。[WXTのコンテンツスクリプト](https://wxt.dev/guide/essentials/content-scripts)

このサンプルはHTMLに属性を付けるだけなので、追加のAPI権限はいりません。拡張機能の表示名を変えたり、APIを使うために権限を追加したりするときは、`wxt.config.ts`の`manifest`に書きます。[WXTのマニフェスト設定](https://wxt.dev/guide/essentials/config/manifest)

## 3. ビルドした拡張機能をChrome・Edgeで確認する

コードを書いたらビルドしてみましょう。

```shellscript
npm run build
```

テンプレートの`build`は`wxt build`を実行します。ビルドが終わると`.output/chrome-mv3/`の直下に`manifest.json`ができます。フォルダー名に`chrome`とありますが、このサンプルではEdgeにも同じフォルダーを読み込ませます。[WXTのブラウザー別ビルド](https://wxt.dev/guide/essentials/target-different-browsers)

1. ブラウザーのアドレスバーで、Chromeなら`chrome://extensions`、Edgeなら`edge://extensions`を開きます。
2. 「デベロッパー モード」または「開発者モード」をオンにして、「パッケージ化されていない拡張機能を読み込む」または「展開して読み込み」を選びます。
3. `manifest.json`が直下にある`.output/chrome-mv3/`を選びます。
4. `https://example.com/`を開き、開発者ツールの「要素（Elements）」で`<html>`に`data-extension-demo="loaded"`が付いたことを確認します。

[Chromeのローカル読み込み手順](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world) ・ [Edgeのローカル読み込み手順](https://learn.microsoft.com/ja-jp/microsoft-edge/extensions/getting-started/extension-sideloading)

コードを変えたら、再ビルドして拡張機能を再読み込みし、最後にページも開き直します。属性が付かないときは、開いたページのURLが`matches`に合っているか見てみてください。ビルド後の`manifest.json`を開き、`content_scripts`のURLパターンとファイル名を確認するのも手です。

## 4. 共有やストア提出に使うZIPを作る

別の人にも試してもらいたいときは、ZIPにして渡せます。

```shellscript
npm run zip
```

このコマンドでビルドも走り、`.output/`にZIPができます。検証用に渡す場合は、受け取った人がZIPを展開して、先ほどと同じ手順でフォルダーを読み込みます。ストアに出す場合は、ZIPを開いてすぐのところに`manifest.json`があることを確認してから提出します。

今回のようにChromeとEdgeで同じ構成なら、ZIPも共用できます。Edgeだけ設定を変えたい場合は`npm run zip -- -b edge`でEdge向けのZIPを作れます。[WXTのパッケージングとストア提出](https://wxt.dev/guide/essentials/publishing)

## Vitestと実ブラウザーで何を確認するか

たとえば「設定値が空なら何も表示しない」といった判定を追加するなら、関数に切り出してVitestでテストできます。HTMLを触る処理には`jsdom`、拡張APIを使う処理には`WxtVitest()`や`fakeBrowser`が使えます。[Vitestのテスト環境](https://vitest.dev/config/environment.html) ・ [WXTの単体テストガイド](https://wxt.dev/guide/essentials/unit-testing)

ブラウザーに読み込んだら、今回でいうと`example.com`で属性が付くかを確認します。設定画面やボタンを追加したら、設定を保存してページを開き直したときに反映されるか、元のページのCSSでボタンの表示が崩れないかも見ておくとよいです。ChromeとEdgeで使うなら、両方で試しておきましょう。

## 既存のViteプロジェクトを拡張機能にする場合

すでにViteのプロジェクトがあるなら、Viteだけで組む手もあります。ポップアップや設定画面のHTMLをビルドの入口に追加し、`manifest.json`は`public/`に入れておきます。コンテンツスクリプトやCSSもビルドに含めて、`dist/`にできたファイル名と`manifest.json`に書いたパスを合わせます。ZIPにするときは`dist/`の中身をまとめます。[Viteのビルドガイド](https://vite.dev/guide/build) ・ [Viteの静的アセットの扱い](https://vite.dev/guide/assets.html#the-public-directory)

逆に既存の拡張機能をWXTに移す場合は、ビルド後にできた`manifest.json`を元のファイルと見比べます。スクリプトが動くURLやタイミング、CSSや設定画面のパスあたりを見ると、設定の移し忘れに気づきやすいです。
