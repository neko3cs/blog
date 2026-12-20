---
Title: Azure Data API Builderの紹介
Category:
- Azure
- Bicep
Date: 2026-02-14T21:02:55+09:00
URL: https://blog.neko3cs.net/entry/introduce-azure-data-api-builder
---

今回はAzure Data API Builderのご紹介です。

過去に仕事で調査していたのですが、最近思い出して再調査してみたのでご紹介します。

## Azure Data API Builder(DAB)とは

以下が公式GitHubリポジトリです。

https://github.com/Azure/data-api-builder

Azure Data API Builderとは、データベース向けに安全でフル機能のRESTおよびGraphQLエンドポイントを作成できる、オープンソースのノーコードツールです。

どのクラウド環境やオンプレミス環境を問わず実行可能なセキュアなCRUD APIデータエンジンになります。

私がこのツールを知ったきっかけは仕事でノーコードツールのバックエンドをノーコードで実装したい要望が上がったときでした。

このツールを知る前までは、ノーコードフロントエンドアプリのバックエンド・永続化処理にASP.NET Core Web APIを用いた実装をおこなっていました。

使用していたノーコードツールには永続化の機能がありましたが、データベースにSQLiteが使用されており、エンタープライズのお客様には要件としては不十分でした。

そのため、ノーコードツールを使っていながら必ずプログラミング実装が必要となってしまい、提供コストが提案の課題となっていました。

ですが、このData API Builderを使用すれば、簡単な設定のみでREST APIを実装できます。永続化にはSQL ServerやPostgreSQLといったエンタープライズ向きなデータベースを使用できます。

そのため、エンタープライズであるが、ノーコードでコストを抑えてサービスを実装したいお客様にこのData API Builderは最適だとチームで考えました。

## 作ったもの

DAB公式にもデプロイ用のサンプルコードが提供されています。

https://github.com/Azure/data-api-builder/tree/main/samples/azure

ですが、今日（2026年2月14日）時点で最終更新は2年前でした。また、Linuxシェルで作られているため、出来るだけBicepに寄せたpwsh版を作ることにしました。

私が作ったものは、以下で管理しています。

https://github.com/neko3cs/neko3cs-lab/tree/main/deploy-data-api-builder-to-azure

内容は以下の通りになっています。

```text
deploy-data-api-builder-to-azure/
  ├── dab-config.json: DABの設定ファイル
  ├── Storage.bicep: Azure Storage AccountをデプロイするBicepコード
  ├── CreateTable.sql: データベースのテーブルを作成するSQLファイル
  ├── Database.bicep: SQL DatabaseをデプロイするBicepコード
  ├── Deploy.ps1: このpwshスクリプトを実行すればデプロイされる
  └── Application.bicep: ACAやApplicationGatewayなどをデプロイするBicepコード
```

以下が構成図になります。エンタープライズを意識した構成になっています。

![Data API BuilderをAzureにデプロイする構成図](/images/20260214/001.png)

### Deploy.ps1

デプロイ用のpwshスクリプトになります。このスクリプトを実行するだけで環境がデプロイされるように作成されています。

処理の大まかな流れとしては以下のようになっています。

1. リソースグループの作成
1. データベースのデプロイ
1. テーブルの作成
1. ストレージアカウントのデプロイ
1. dab-config.jsonのアップロード
1. アプリケーションのデプロイ

実行後に以下のファイルを出力するようになっています。

|ファイル|内容|
|--|--|
|`connectionString.txt`|DBの接続文字列|
|`dabUrl.txt`|DABのアクセスURL|

### CreateTable.sql

サンプル用のテーブルを作成するSQLファイルになります。

Deploy.ps1だけで環境構築が済むようにDDLを用意しています。

### Database.bicep

SQL Database（SQL Server）をデプロイするためのBicepコードです。

AzureサービスとデプロイしているローカルPCのIPアドレスからの接続のみ許可するようにファイアウォール設定がされています。

しかし、デフォルトではDeploy.ps1にて全端末からのアクセスを許可するようになっているため、以下の部分にIPアドレスを記載してデプロイします。

```powershell
$SqlPublicIpAddress = "*" # 自端末のIPアドレスに書き換える
```

### dab-config.json

dabコマンドにて生成します。この設定ファイルによって、誰がどのリソース（=DBのテーブル）にアクセスできるかを制限します。

dabコマンドの詳細な仕様、インストール方法、ファイルの生成方法は以下の公式情報をご確認ください。

https://github.com/Azure/data-api-builder?tab=readme-ov-file#getting-started

### Storage.bicep

Storage AccountをデプロイするBicepコードです。

dab-config.jsonはコンテナーが閲覧可能なストレージとして事前に用意しなければなりません。

Storage Accountをデプロイ後、Deploy.ps1にてdab-config.jsonをアップロードしております。

### Application.bicep

アプリケーション部分をデプロイするBicepコードです。

主に以下のような構成になっています。

```text
[Internet] -> [Application Gateway/WAF] -> [Azure Container App(DAB)]
```

まず、フロントにアプリケーションゲートウェイを配置し、WAFにてセキュリティ対策しています。

ACAはサブネットを切っており、外部から直接アクセスできないようになっています。

デフォルトではHTTP通信をするようになっていますが、設定でHTTPSも利用できるようになっています。

ですが、私の作ったBicepコードだと自分でSSL証明書を用意しないといけません。そのため、いったんHTTPでデプロイしてから、Azure Portalで無償のSSL証明書を使ったHTTPS通信に切り替えるといいと思います。

## おわりに

今回はAzure Data API BuilderというノーコードでREST APIを実装できるツールを紹介しました。

このツールはもっと注目されてもいいのではないかと思っています。ノーコードツールでフロントエンドを実装してバックエンドは…？ってなるケースはよくあると思うからです。

私は引き続き、このツールに注目し、また仕事で使える機会があれば取り上げたいと思いました。
