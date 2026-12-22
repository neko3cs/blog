---
Title: Excel を読み取るコマンドレットを見つけたので SQL Server にデータを入れる PowerShell スクリプトを書いてみた。
Category:
- PowerShell
- SQL Server
- Excel
- テスト自動化
Date: 2020-09-13T23:23:06+09:00
URL: https://blog.neko3cs.net/entry/import-excel-to-sql-server-with-powershell
---

こんなものを見つけました。

[ImportExcel 7.1.1](https://www.powershellgallery.com/packages/ImportExcel/7.1.1)

Excelを読み取れるPowerShellのコマンドレットです。

思いつくことは1つですね？

そう、Excelでテストデータを作成し、データベースに`Insert`するスクリプトの作成です。

なので、試しに書いてみました。

## `Import-Excel`コマンドレットの使い方

使い方は簡単で、こんなExcelシートに対しては、

![f:id:neko3cs:20200913230900p:plain](/images/20200913/20200913230900.png)

以下の通り、ファイル名とシート名を指定して値を取得出来ます。

```shellscript
PS> Import-Excel -Path .\TestData.xlsx -WorksheetName "PriceOfFruits"
```

実行結果は以下の通りです。

![f:id:neko3cs:20200913230642p:plain](/images/20200913/20200913230642.png)

ちなみに、シート名を指定せずに実行した場合は1番目のシートが取得対象シートになります。

こんな風にテーブルの開始セルが`A1`から始まっていなくても、

![f:id:neko3cs:20200913231004p:plain](/images/20200913/20200913231004.png)

以下のように、開始行と開始列を指定してあげれば取得出来ます。

```shellscript
PS> Import-Excel -Path .\TestData.xlsx -WorksheetName "AgeOfEmployee" -StartRow 4 -StartColumn 2
```

![f:id:neko3cs:20200913234044p:plain](/images/20200913/20200913234044.png)

## 検証環境構築

以下のようなスキームのテーブルを雑に用意します。

![f:id:neko3cs:20200913224851p:plain](/images/20200913/20200913224851.png)

よく使われそうな数字、文字列、時間、真偽値、あと、バイナリーも一応用意しました。

テストデータとなるExcelは以下の通りです。<sup id="fnref-1d9822cc"><a href="#fn-1d9822cc">\*1</a></sup>

![f:id:neko3cs:20200913224932p:plain](/images/20200913/20200913224932.png)

データベースのテーブルに合わせてExcelにテーブルを用意します。

今回は面倒くさいのでバイナリーには`NULL`を入れます。

## スクリプトの実装

Excelからデータを読み取るスクリプトは以下の感じで実装しました。

```shellscript
#!pwsh

param(
    [string]$Path,
    [string]$WorkSheetName
)

$SampleTable = Import-Excel $Path `
    -WorksheetName $WorkSheetName

foreach ($Record in $SampleTable) {
    sqlcmd `
        -S localhost `
        -E `
        -Q "insert into [TestDatabase].[dbo].[SampleTable] values ('$($Record.IntValue)','$($Record.StringValue)','$($Record.DateTimeValue)', '$($Record.BooleanValue)', $($Record.BinaryValue));"
}
```

動作確認程度なので結構雑に書いてます。

重要なのは`'`の有無だと思います。

`NULL`の場合は`'`を外さないとエラーか`nvarchar`とかの場合は文字列として入ってしまうのでif文とかで分岐させる必要がありますね。

`varbinary`とかも`OPENROWSET`関数とかでバイナリー値を読み取って渡したりする必要があると思うので少し工夫が必要です。

それ以外の型の場合は`'`を付けちゃえばインサート出来そうです。

## 実行結果

スクリプトを実行してみた結果は以下の通りです。

![f:id:neko3cs:20200913231733p:plain](/images/20200913/20200913231733.png)

スクリプトは正常に実行されています。

![f:id:neko3cs:20200913230206p:plain](/images/20200913/20200913230206.png)

テーブルにもきちんと値が登録されました。

今回は1テーブルしか使いませんでしたが、シート名をテーブル物理名とかにしておけば`foreach`回して複数テーブルにも対応出来そうですね。

また、`sqlcmd`でSQLを発行するスクリプトを書きましたが、SQLファイルを出力するPowerShellスクリプトを作ってもいいかもしれません。

汎用的なスクリプトが作れたら私の[PowerShell スクリプト保管リポジトリ](https://github.com/neko3cs/pwsh-tools)にでもおいておこうと思います。

* * *

## 2020.09.18 追記

汎用的なスクリプト一応作ったので貼っておきます。

`varbinary`に対応してないなど、完璧ではないですが、 `identity_insert`に対応させてあったりある程度使えると思います。

ご参考までにご活用ください。

[neko3cs/pwsh-tools](https://github.com/neko3cs/pwsh-tools/blob/master/Out-TestDataSqlFromExcel.ps1)

* * *

<span id="fn-1d9822cc"></span>[*1](#fnref-1d9822cc): テストデータをExcelで作る場合はセルの型を文字列にしておくことを強く推奨します。時間とかが化けるので...。
