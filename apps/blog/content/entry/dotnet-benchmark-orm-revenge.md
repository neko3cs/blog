---
Title: .NET10でORMをベンチマークしてみた。(リベンジ)
Category:
- .NET
- ORM
Date: 2026-02-23T02:12:36+09:00
URL: https://blog.neko3cs.net/entry/dotnet-benchmark-orm-revenge
---

## はじめに

過去に .NET 9を使って .NETのORMの性能比較をした記事を投稿しました。

[.NET9でORMをベンチマークしてみた。](/entry/dotnet-benchmark-orm)

ですが、コメントで次のようなご意見をいただきました。

![DbContextの使い回しを指摘するコメント](/images/20260223/001.png)

たしかに、前回検証した際のコードはDbContextをOrmBenchmarksクラスのフィールドとして持ち、ベンチマークが終わるまで使い回すコードになっていました。

これにより、EF Coreのキャッシュ機能が効いて、フェアじゃない検証になってしまっていました。

前回の検証から時間も経っているため、条件を見直して改めて検証をしてみようと思いました。

## 検証条件

検証で使用したプログラムは以下にあります。

https://github.com/neko3cs/neko3cs-lab/tree/main/dotnet-benchmark-orm

BenchmarkDotNetで出力される検証条件は以下の通りになります。

`report.md`

```markdown
BenchmarkDotNet v0.15.8, macOS Sequoia 15.7.4 (24G517) [Darwin 24.6.0]
Intel Core i7-8559U CPU 2.70GHz (Coffee Lake), 1 CPU, 8 logical and 4 physical cores
.NET SDK 10.0.102
  [Host] : .NET 10.0.2 (10.0.2, 10.0.225.61305), X64 RyuJIT x86-64-v3

Runtime=.NET 10.0  Concurrent=True  Server=True
Toolchain=InProcessEmitToolchain  IterationCount=10  WarmupCount=3
```

また、データベースにはSQL Server 2025 (SQL Server on Linux on Docker)を使用しました。

データは前回と同様にAdventureWorks2025を利用します。ダウンロード元はこちらです。

[AdventureWorks サンプル データベース - SQL Server | Microsoft Learn](https://learn.microsoft.com/ja-jp/sql/samples/adventureworks-install-configure?view=sql-server-ver16&tabs=ssms#download-backup-files)

対象テーブルはデータ量が一番大きかった`[Person].[Person]`とします。

処理種別はSELECTのみとします。

## 検証対象

今回はバリエーションを増やして、以下の通りのパターンを検証します。

| No. | パターン                                                    | 説明                                         |
| --- | ----------------------------------------------------------- | -------------------------------------------- |
| 1   | SqlCommand - SELECT                                         | SqlDataReaderを用いた方法。                  |
| 2   | EntityFramework Core (from Model) - SELECT                  | モデル名を指定して取得する方法               |
| 3   | EntityFramework Core (from Model and AsNoTracking) - SELECT | No.2に`AsNoTracking()`をつけて高速化したもの |
| 4   | EntityFramework Core (from SQL) - SELECT                    | `FromSqlRow()`で生SQLを用いた方法            |
| 5   | EntityFramework Core (from SQL and AsNoTracking) - SELECT   | No.4に`AsNoTracking()`をつけて高速化したもの |
| 6   | Dapper - SELECT                                             | Dapperを用いた方法                           |

## 検証結果・考察

詳しい検証結果は次節に記載します。概ね、誤差レベルと考えていいんじゃないかという結果になりました。
全体的に「SqlCommand - SELECT」と「Dapper - SELECT」が速いように見えます。ですが、試行を繰り返すとEF Coreが速くなったり、一番速そうなSqlDataReaderが遅くなったりします。
このばらつきはDBとのネットワーク通信やコネクションプールから接続を取得したり新規で作ったりみたいな挙動があったりするのかなと仮説します。
この辺の要因について、厳密にこれだっていう根拠が筆者では思いつきませんでした。

### 1回目

| Method                                                        |     Mean |    Error |   StdDev |      Min |      Max |   Median | Rank |        Gen0 |       Gen1 |      Gen2 | Allocated |
| ------------------------------------------------------------- | -------: | -------: | -------: | -------: | -------: | -------: | ---: | ----------: | ---------: | --------: | --------: |
| 'Dapper - SELECT'                                             | 815.5 ms | 23.25 ms | 15.38 ms | 798.3 ms | 840.8 ms | 810.3 ms |    1 | 113000.0000 | 21000.0000 | 3000.0000 | 532.47 MB |
| 'SqlCommand - SELECT'                                         | 822.9 ms | 81.28 ms | 53.76 ms | 760.4 ms | 910.7 ms | 802.1 ms |    1 | 114000.0000 | 24000.0000 | 4000.0000 | 530.32 MB |
| 'EntityFramework Core (from SQL and AsNoTracking) - SELECT'   | 831.7 ms | 21.02 ms | 13.90 ms | 808.2 ms | 852.7 ms | 836.1 ms |    1 | 114000.0000 | 24000.0000 | 3000.0000 | 534.14 MB |
| 'EntityFramework Core (from Model and AsNoTracking) - SELECT' | 838.1 ms | 50.82 ms | 33.62 ms | 787.0 ms | 900.0 ms | 842.1 ms |    1 | 114000.0000 | 24000.0000 | 3000.0000 | 534.14 MB |
| 'EntityFramework Core (from SQL) - SELECT'                    | 838.4 ms | 33.60 ms | 22.22 ms | 806.8 ms | 884.6 ms | 835.1 ms |    1 |  95000.0000 | 26000.0000 | 4000.0000 | 546.45 MB |
| 'EntityFramework Core (from Model) - SELECT'                  | 842.7 ms | 32.50 ms | 19.34 ms | 822.2 ms | 880.5 ms | 841.4 ms |    1 |  95000.0000 | 26000.0000 | 4000.0000 | 546.46 MB |

### 2回目

| Method                                                        |     Mean |    Error |   StdDev |      Min |      Max |   Median | Rank |        Gen0 |       Gen1 |      Gen2 | Allocated |
| ------------------------------------------------------------- | -------: | -------: | -------: | -------: | -------: | -------: | ---: | ----------: | ---------: | --------: | --------: |
| 'SqlCommand - SELECT'                                         | 774.4 ms | 70.48 ms | 46.62 ms | 674.8 ms | 838.4 ms | 781.0 ms |    1 | 112000.0000 | 20000.0000 | 3000.0000 |  530.3 MB |
| 'EntityFramework Core (from Model and AsNoTracking) - SELECT' | 778.2 ms | 34.83 ms | 20.72 ms | 752.0 ms | 813.0 ms | 779.2 ms |    1 | 112000.0000 | 24000.0000 | 3000.0000 | 534.07 MB |
| 'Dapper - SELECT'                                             | 796.5 ms | 61.62 ms | 36.67 ms | 754.8 ms | 873.4 ms | 795.8 ms |    1 | 111000.0000 | 24000.0000 | 3000.0000 | 532.42 MB |
| 'EntityFramework Core (from SQL and AsNoTracking) - SELECT'   | 797.1 ms | 28.68 ms | 17.07 ms | 763.0 ms | 820.3 ms | 796.7 ms |    1 | 112000.0000 | 23000.0000 | 3000.0000 | 534.07 MB |
| 'EntityFramework Core (from Model) - SELECT'                  | 800.1 ms | 31.22 ms | 20.65 ms | 768.3 ms | 835.2 ms | 799.9 ms |    1 |  95000.0000 | 26000.0000 | 4000.0000 | 546.39 MB |
| 'EntityFramework Core (from SQL) - SELECT'                    | 807.2 ms | 28.41 ms | 18.79 ms | 775.6 ms | 832.3 ms | 813.9 ms |    1 |  95000.0000 | 26000.0000 | 4000.0000 | 546.38 MB |

### 3回目

| Method                                                        |     Mean |     Error |   StdDev |      Min |      Max |   Median | Rank |        Gen0 |       Gen1 |      Gen2 | Allocated |
| ------------------------------------------------------------- | -------: | --------: | -------: | -------: | -------: | -------: | ---: | ----------: | ---------: | --------: | --------: |
| 'Dapper - SELECT'                                             | 787.3 ms |  26.62 ms | 13.92 ms | 761.7 ms | 809.5 ms | 788.2 ms |    1 | 111000.0000 | 21000.0000 | 3000.0000 | 532.42 MB |
| 'EntityFramework Core (from SQL and AsNoTracking) - SELECT'   | 793.9 ms |  31.16 ms | 18.54 ms | 772.6 ms | 833.2 ms | 793.9 ms |    1 | 111000.0000 | 25000.0000 | 3000.0000 | 534.13 MB |
| 'EntityFramework Core (from Model) - SELECT'                  | 811.7 ms |  24.90 ms | 16.47 ms | 789.2 ms | 840.1 ms | 811.0 ms |    1 |  96000.0000 | 26000.0000 | 4000.0000 | 546.45 MB |
| 'EntityFramework Core (from SQL) - SELECT'                    | 815.0 ms |  20.52 ms | 12.21 ms | 794.3 ms | 839.4 ms | 812.4 ms |    1 |  95000.0000 | 25000.0000 | 3000.0000 | 546.47 MB |
| 'EntityFramework Core (from Model and AsNoTracking) - SELECT' | 866.2 ms | 106.80 ms | 70.64 ms | 780.1 ms | 987.2 ms | 874.8 ms |    1 | 114000.0000 | 24000.0000 | 3000.0000 | 534.11 MB |
| 'SqlCommand - SELECT'                                         | 883.0 ms |  71.10 ms | 47.03 ms | 821.1 ms | 963.7 ms | 877.3 ms |    1 | 110000.0000 | 20000.0000 | 3000.0000 | 530.29 MB |

### 4回目

| Method                                                        |     Mean |     Error |   StdDev |      Min |        Max |   Median | Rank |        Gen0 |       Gen1 |      Gen2 | Allocated |
| ------------------------------------------------------------- | -------: | --------: | -------: | -------: | ---------: | -------: | ---: | ----------: | ---------: | --------: | --------: |
| 'SqlCommand - SELECT'                                         | 756.8 ms |  99.43 ms | 65.77 ms | 667.1 ms |   847.2 ms | 774.1 ms |    1 | 113000.0000 | 20000.0000 | 3000.0000 | 530.35 MB |
| 'Dapper - SELECT'                                             | 866.9 ms |  41.47 ms | 24.68 ms | 818.3 ms |   895.8 ms | 877.1 ms |    1 | 112000.0000 | 24000.0000 | 3000.0000 | 532.46 MB |
| 'EntityFramework Core (from Model) - SELECT'                  | 872.3 ms | 102.17 ms | 60.80 ms | 814.7 ms | 1,001.5 ms | 861.8 ms |    1 |  95000.0000 | 26000.0000 | 4000.0000 | 546.44 MB |
| 'EntityFramework Core (from SQL and AsNoTracking) - SELECT'   | 876.0 ms |  70.63 ms | 36.94 ms | 825.8 ms |   931.2 ms | 873.3 ms |    1 | 113000.0000 | 24000.0000 | 3000.0000 | 534.12 MB |
| 'EntityFramework Core (from Model and AsNoTracking) - SELECT' | 883.0 ms |  99.06 ms | 58.95 ms | 804.1 ms |   991.2 ms | 892.4 ms |    1 | 114000.0000 | 24000.0000 | 3000.0000 | 534.13 MB |
| 'EntityFramework Core (from SQL) - SELECT'                    | 892.5 ms |  75.49 ms | 44.92 ms | 834.5 ms |   979.8 ms | 893.0 ms |    1 |  96000.0000 | 26000.0000 | 4000.0000 | 546.46 MB |

### 5回目

| Method                                                        |     Mean |     Error |    StdDev |      Min |        Max |   Median | Rank |        Gen0 |       Gen1 |      Gen2 | Allocated |
| ------------------------------------------------------------- | -------: | --------: | --------: | -------: | ---------: | -------: | ---: | ----------: | ---------: | --------: | --------: |
| 'EntityFramework Core (from SQL and AsNoTracking) - SELECT'   | 785.3 ms |  46.62 ms |  30.84 ms | 747.2 ms |   848.7 ms | 778.1 ms |    1 | 112000.0000 | 20000.0000 | 3000.0000 | 534.07 MB |
| 'EntityFramework Core (from SQL) - SELECT'                    | 821.3 ms |  64.15 ms |  33.55 ms | 785.0 ms |   876.5 ms | 809.9 ms |    1 |  95000.0000 | 25000.0000 | 3000.0000 | 546.41 MB |
| 'Dapper - SELECT'                                             | 824.3 ms |  42.99 ms |  25.59 ms | 802.5 ms |   882.4 ms | 815.2 ms |    1 | 112000.0000 | 21000.0000 | 3000.0000 | 532.46 MB |
| 'EntityFramework Core (from Model) - SELECT'                  | 869.0 ms | 126.12 ms |  83.42 ms | 761.3 ms | 1,025.2 ms | 850.9 ms |    1 |  95000.0000 | 26000.0000 | 4000.0000 |  546.4 MB |
| 'SqlCommand - SELECT'                                         | 903.8 ms |  74.98 ms |  44.62 ms | 831.2 ms |   969.4 ms | 911.4 ms |    1 | 112000.0000 | 24000.0000 | 3000.0000 | 530.34 MB |
| 'EntityFramework Core (from Model and AsNoTracking) - SELECT' | 954.4 ms | 236.46 ms | 156.40 ms | 828.1 ms | 1,206.6 ms | 862.7 ms |    1 | 114000.0000 | 24000.0000 | 3000.0000 | 533.97 MB |

## おわりに

今回の検証では、前回と打って変わってあまりORMによるクエリ速度の誤差はなさそうということがわかりました。

むしろ、重厚なORMであるEntity Framework CoreがSqlDataReaderに肉薄するというのは、EF Core開発チームの並ならぬ努力を感じました。

この結果を踏まえると、余程真心込めて生SQLを書きたいわけでもなければ、Entity Framework Coreを選んでおけば失敗にはならないんじゃないかなと感じました。キャッシュが効けばさらに高速になりますし。（最悪、生SQL書けるので）

でも、今回は単純なSELECTしかしていませんが、JOINなどが含まれる複雑なクエリの場合どうなるのか、などもう少し探求は必要そうです。
