# 図書検索画面の仕様書

Windowsの游ゴシックとTectonicを使います。初回のビルドにはインターネット接続が必要です。
展開したフォルダでPowerShellを開き、次のコマンドを実行すると `main.pdf` ができます。

```powershell
tectonic main.tex
```

- `main.tex` で読み込み順を指定します。
- `overview.tex` で画面名、画面ID、版、概要を変更します。
- `search.tex` で項目、処理、結果、確認例を変更します。
- `spec.sty` でフォント、余白、見出しの色を指定します。游ゴシックがない場合は `\setmainfont` の標準書体と太字をインストール済みの日本語フォントに変更してください。
