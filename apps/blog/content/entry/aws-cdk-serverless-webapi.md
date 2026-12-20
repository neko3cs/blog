---
Title: AWS CDKを使ってサーバーレスなWeb APIインフラを構築してみた（Fargate + Aurora Serverless v2）
Category:
- AWS
- TypeScript
- IaC
Date: 2026-02-20T22:49:47+09:00
URL: https://blog.neko3cs.net/entry/aws-cdk-serverless-webapi
---

## はじめに

IaCの学習としてAWS CDKを用いたWeb API環境の構築を行いました。
Twitterのフォロワーさんから「AWSでIaCするならCDKでしょ」と勧められたため、AWS CDKに挑戦してみました。

## アーキテクチャ構成

![AWS CDKで構築する環境のアーキテクチャ構成図](/images/20260220/001.png)

ECS FargateとAurora Serverless v2を組み合わせた構成です。

- **Compute**: AWS Fargate (ECS) + Hono (Node.js)
- **Database**: Amazon Aurora Serverless v2 (PostgreSQL)
- **Network**: 3層構造のVPC (Public, App, Db)

## 作成したコード

作成したコードは以下のリポジトリに公開しています。

https://github.com/neko3cs/neko3cs-lab/tree/main/awscdk-basic-serverless-webapi

## 実装のアプローチ

実装にあたっては、[とらのあなラボの技術ブログ](https://toranoana-lab.hatenablog.com/entry/2024/08/15/130000)を参考にしました。

特定のレイヤーごとにConstructを分割して記述する手法を採用したことで、コードの整理と役割の明確化を図ることができました。
とらのあなラボではサービスごとにConstructを分けていましたが、Geminiと壁打ちする中でレイヤーごとに分けた方がすっきりするなと思ってそうしています。

## デプロイ時に直面した課題

実装そのものよりも、AWSアカウントの制限に時間を要しました。
ルートアカウントのパスワードを長期間変更していなかったことが原因でセキュリティ制限がかかっており、ALBなどのリソースがデプロイできない状態でした。
この問題は、AWSサポートへの問い合わせと制限解除の依頼を行うことで解決しました。

みんなもAWSルートアカウントのパスワードは定期的に変えようね☝️

## AWS CDKの所感

### 良かった点

- **学習コスト**: 普段利用しているTypeScriptで記述できるため、Azure BicepやTerraformと比較して導入のハードルが低いと感じました。
- **開発体験**: エディターによる型補完が効く点は大きなメリットです。

### 課題に感じた点

- **記述スタイル**: プログラミング言語による命令的な記述よりも、BicepやTerraformのような宣言的なIaCの方が構造を把握しやすいのではないかという感触を持っています。

## 動作確認

アカウント制限の解除後、正常にデプロイを完了できました。
`/conn-db`エンドポイントからデータベース接続成功のレスポンスが返ることを確認し、自力でのインフラ構築を完遂できました。

## まとめ

AWS CDKを使ってWeb API環境のインフラをIaCしました。
今回はサンプル構成のため、本来であればWeb API認証機能は省いてしまいましたが、AWS SDKを使えばSecrets Managerを活用したもっと便利な実装ができるかもしれないですね。
今回は疲れたのでここまでとします。
