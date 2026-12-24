---
Title: ASP.NET Core ModuleをインストールしたらIISのハンドラーマッピングも手動で追加する？
Category:
- 備忘録
- ASP.NET Core
Date: 2019-10-04T18:54:45+09:00
URL: https://blog.neko3cs.net/entry/notes-on-installing-aspnet-core-module-to-server
---

おしごとで勘違いしたので備忘録。

ASP.NET Core Moduleをインストールしたあと、IISのハンドラーマッピングも手作業で追加するものだと思っていました。これ、発行したアプリの`web.config`に書いてあるんですね。

ASP.NET CoreをIISでホストする時は、サーバに[.NET Hosting Bundle](https://learn.microsoft.com/ja-jp/aspnet/core/host-and-deploy/iis/hosting-bundle)をインストールすると、ASP.NET Core Moduleも一緒に入ります。

Visual StudioでASP.NET Coreアプリを発行した時の`web.config`を一部抜粋します。

```xml
<system.webServer>
    <handlers>
        <add name="aspNetCore" path="*" verb="*" modules="AspNetCoreModuleV2" resourceType="Unspecified" />
    </handlers>
    <aspNetCore processPath="dotnet" arguments=".\WebApplication1.dll" stdoutLogEnabled="false" stdoutLogFile=".\logs\stdout" hostingModel="InProcess" />
</system.webServer>
```

よく見ると`<handlers>`の中に`modules="AspNetCoreModuleV2"`と書いてあります。この`web.config`をアプリと一緒に配置すれば、IISマネージャーの［ハンドラー マッピング］から［モジュール マップの追加］をする必要はないです。
