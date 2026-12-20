---
Title: .NETでの有名なライブラリ・フレームワーク
Category:
- .NET
- C#
Date: 2025-01-11T16:41:10+09:00
URL: https://blog.neko3cs.net/entry/dotnet-famous-library-and-framework
---

## はじめに

業務のシステム開発で重要になるのは、ライブラリ・フレームワーク選定だと思います。
今回はそのライブラリ・フレームワーク選定のサポートになるように、これを使っておけば問題ないというライブラリ・フレームワークを列挙したいと思います。

なお、この記事は流行などを見て定期的に更新していこうと思います。

## ライブラリ一覧

| **分野** | **ライブラリ名** | **用途** | **Microsoft製** | **備考** |
|--|--|--|--|--|
| **ファイル操作** | [CsvHelper](https://github.com/JoshClose/CsvHelper) | 高性能で柔軟なCSVファイルの読み取り、編集。 | | |
| | [OpenXml.SDK](https://github.com/OfficeDev/Open-XML-SDK) | Excelファイルの生成、読み取り、編集。 | | |
| | [FixedLengthHelper](https://github.com/nuitsjp/FixedLengthHelper) | 固定長ファイルの読み取り、編集。 | | |
| | [PdfSharp](https://github.com/empira/PDFsharp) | PDFファイルの作成、編集、解析。 | | |
| | [SharpZipLib](https://github.com/icsharpcode/SharpZipLib) | ZIP、GZIPなどの圧縮・解凍。 | | |
| **ネットワーク操作** | [FluentFTP](https://github.com/robinrodricks/FluentFTP) | FTP/SFTPサーバーへの接続。 | | |
| | [SSH.NET](https://github.com/sshnet/SSH.NET) | SSH接続やSFTP通信。 | | |
| | [WebSocketSharp](https://github.com/sta/websocket-sharp) | WebSocket通信の実現。 | | |
| **データ処理** | [System.Text.Json](https://github.com/dotnet/runtime/tree/main/src/libraries/System.Text.Json) | JSONデータの解析と生成。 | ⭐️ | |
| | [System.Xml.Linq](https://github.com/dotnet/runtime/tree/main/src/libraries/System.Private.Xml.Linq) | XMLデータの読み書き。 | ⭐️ | |
| **データベース操作** | [Dapper](https://github.com/DapperLib/Dapper) | 軽量なORMライブラリ。 | | パフォーマンスやカスタマイズが欲しいならDapper。 |
| | [SqlBulkCopier](https://github.com/nuitsjp/SqlBulkCopier) | SQL Serverへのバルクコピー。 | | |
| **テストとデバッグ** | [xUnit](https://github.com/xunit/xunit) | 人気の高いテストフレームワーク。 | | テストライブラリは色々あるけどこれ使っとけば間違いない。 |
| | [Moq](https://github.com/moq/moq4) | テスト用モックオブジェクトの生成。 | | |
| | [FluentAssertions](https://github.com/fluentassertions/fluentassertions) | テストでの直感的なアサーションの記述。 | | とりあえず入れとけ。 |
| **セキュリティ** | [System.Security.Cryptography](https://github.com/dotnet/runtime/tree/main/src/libraries/System.Security.Cryptography) | 暗号化、ハッシュ化、鍵管理。 | ⭐️ | |
| | [System.IdentityModel.Tokens.Jwt](https://github.com/AzureAD/azure-activedirectory-identitymodel-extensions-for-dotnet) | JWTの生成と解析。 | ⭐️ | |
| | [Microsoft.AspNetCore.DataProtection](https://github.com/dotnet/aspnetcore/tree/main/src/DataProtection) | アプリケーション用データ保護API。 | ⭐️ | |

## フレームワーク一覧

| **分野** | **フレームワーク名** | **用途** | **Microsoft製** | **備考** |
|--|--|--|--|--|
| **Webアプリケーション** | [ASP.NET Core MVC](https://github.com/dotnet/aspnetcore) | MVC（Model-View-Controller）パターンを使用したWebアプリケーション開発。 | ⭐️ | |
| | [ASP.NET Core Web API](https://github.com/dotnet/aspnetcore) | RESTful APIを構築するためのフレームワーク。 | ⭐️ | |
| | [Blazor](https://github.com/dotnet/aspnetcore/tree/main/src/Components) | WebAssemblyを使用したシングルページアプリケーション (SPA) 開発。 | ⭐️ | |
| | [ASP.NET Core SignalR](https://github.com/dotnet/aspnetcore/tree/main/src/SignalR) | リアルタイムWeb通信を実現するためのフレームワーク。 | ⭐️ | |
| **デスクトップアプリケーション** | [Windows Presentation Foundation (WPF)](https://github.com/dotnet/wpf) | デスクトップアプリケーション用のUIフレームワーク。 | ⭐️ | デスクトップのみならWPF。 |
| | [.NET MAUI](https://github.com/dotnet/maui) | マルチプラットフォームアプリケーションの開発を支援するフレームワーク。 | ⭐️ | モバイルアプリも視野にある場合はMAUI。 |
| **ゲーム開発** | [Unity](https://unity.com/) | ゲームエンジン。C#スクリプトを使用して2D/3Dゲームを開発。 | | |
| **マイクロサービス** | [.NET Aspire](https://github.com/dotnet/aspire) | Microsoft公式のマイクロサービスフレームワーク。 | ⭐️ | |
| **データアクセス** | [Entity Framework Core](https://github.com/dotnet/efcore) | データベースアクセスを簡単にするORMフレームワーク。 | ⭐️ | 全部いい感じにやって欲しいならEntity Framework Core。 |
