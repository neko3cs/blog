---
Title: DDDに頼らないクリーンアーキテクチャ入門
Category:
- 設計
- CleanArchitecture
- C#
- DDD
Date: 2026-12-22T15:40:00+09:00
URL: https://blog.neko3cs.net/entry/clean-architecture-without-ddd
---

## はじめに

「クリーンアーキテクチャには興味があるけど、DDD はちょっと……」という方向けに、もう少し気軽に取り入れられるクリーンアーキテクチャを考えてみました。

今回は注文の登録画面と一覧画面を例にします。

登録画面では顧客と商品を選択し、商品ごとに数量を入力します。一覧画面に表示する項目は注文番号と顧客名の 2 項目です。

ここで、一覧画面に注文ごとの明細の行数も表示してほしいという要望があったとします。

SQL であれば明細を COUNT して取得する項目を 1 つ増やせば済みますが、登録と一覧の取得で同じ `Order` クラスを使用していた場合、少し悩みます。

`Order` クラスに `LineCount` プロパティを追加することも考えられますが、そもそも明細のコレクションを持っているので `Items.Count` で取得できそうです。

ですが、行数を取得するためだけに明細をすべて取得するのはあまりやりたくありません。

これをドメイン駆動設計（DDD）を使わずにクリーンアーキテクチャで実装するとどうなるか、C# で書いてみます。

## クリーンアーキテクチャと DDD

[クリーンアーキテクチャの同心円の図](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)を見ると、一番内側に Entities、その外側に Use Cases と書いてあります。

この Entities に何を実装するかを考えたときに、注文を集約にして、注文番号を値オブジェクトにして、といった具合に DDD を取り入れる方法があります。

ですが、クリーンアーキテクチャを採用する上で DDD は必須ではありません。上記の図で矢印が示しているのはソースコードの依存関係で、内側のコードから外側のコードを参照しないというルールがあります。

例えば、注文の登録に Entity Framework Core（以下 EF Core）を使用する場合、UseCase に直接 `DbContext` を渡すと、UseCase を実装するプロジェクトから EF Core を参照する必要があります。

今回はこの参照をなくすことを考えます。

## 注文登録処理の実装

注文を登録する際に顧客 ID と明細の一覧を渡し、戻り値として注文 ID を受け取るようにします。明細は商品 ID と数量の 2 項目です。

まず、Application プロジェクトに以下のインターフェースと引数、戻り値の型を定義します。

```csharp
public sealed record OrderItemArgs(Guid ProductId, int Quantity);

public sealed record OrderInsertArgs(
    Guid CustomerId,
    IReadOnlyList<OrderItemArgs> Items);

public sealed record OrderInsertResult(Guid OrderId);

public interface IOrderInsertCommand
{
    Task<OrderInsertResult> InvokeAsync(
        OrderInsertArgs args, CancellationToken ct);
}
```

この時点ではまだ DB に登録する処理を実装していませんが、`IOrderInsertCommand` を使用して UseCase を実装できます。

今回は明細が 1 行もない場合や、数量が 0 以下の明細がある場合は登録できないようにします。

```csharp
public sealed class OrderUseCase(IOrderInsertCommand insertCommand)
{
    public Task<OrderInsertResult> CreateAsync(
        OrderInsertArgs args, CancellationToken ct)
    {
        if (args.Items.Count == 0)
        {
            throw new ArgumentException("明細を入力してください。");
        }

        if (args.Items.Any(item => item.Quantity <= 0))
        {
            throw new ArgumentException("数量は1以上で入力してください。");
        }

        return insertCommand.InvokeAsync(args, ct);
    }
}
```

明細の有無をチェックして、数量をチェックして、問題がなければ登録します。処理の流れは上から順番にコードを読んだ通りです。

これって、よく見ると従来の[トランザクションスクリプト](https://martinfowler.com/eaaCatalog/transactionScript.html)なんですよね。

ちなみに、明細が 0 行の場合に `InvokeAsync` が呼ばれないことを確認するだけであれば、テスト用の DB は必要ありません。`InvokeAsync` が呼ばれたらテストが失敗するように `IOrderInsertCommand` を実装しておけば確認できます。

## EF Core を使用した登録処理の実装

Infrastructure プロジェクトから Application プロジェクトを参照して、先ほどの `IOrderInsertCommand` を実装します。

`AppDbContext` と、テーブルに対応する `Order`、`OrderItem` は用意できているものとします。ここでは注文 ID を注文番号として使います。

```csharp
public sealed class OrderInsertCommand(AppDbContext db) : IOrderInsertCommand
{
    public async Task<OrderInsertResult> InvokeAsync(
        OrderInsertArgs args, CancellationToken ct)
    {
        var order = new Order
        {
            Id = Guid.NewGuid(),
            CreatedAt = DateTimeOffset.UtcNow,
            CustomerId = args.CustomerId,
            Items = args.Items.Select(item => new OrderItem
            {
                ProductId = item.ProductId,
                Quantity = item.Quantity
            }).ToList()
        };

        db.Orders.Add(order);
        await db.SaveChangesAsync(ct);

        return new OrderInsertResult(order.Id);
    }
}
```

あとは ASP.NET Core の起動時に DI コンテナーに登録します。`AppDbContext` の登録は省略しています。

```csharp
builder.Services.AddScoped<IOrderInsertCommand, OrderInsertCommand>();
builder.Services.AddScoped<OrderUseCase>();
```

Controller から注文を登録する際の呼び出し順と、ソースコードの依存関係は以下のようになります。

| | 向き |
| --- | --- |
| 実行時の呼び出し | Presentation → Application → Infrastructure |
| ソースコードの依存 | Presentation → Application ← Infrastructure |

`OrderUseCase` が呼び出しているのは `IOrderInsertCommand.InvokeAsync` です。実行時には `OrderInsertCommand` のメソッドが呼ばれますが、Application から Infrastructure へのプロジェクト参照はありません。

なお、上記の Presentation は Controller を指しています。DI コンテナーへの登録をおこなう `Program.cs` からは Infrastructure も参照しています。

Application と Infrastructure の間だけ、呼び出し順と依存関係の矢印の向きが逆になっています。ここで依存性逆転の原則（DIP）を使っています。

依存性逆転の原則（DIP）の説明にあたっては、Atsushi Nakamura さんの以下の記事を参考にしました。

[世界一わかりやすいクリーンアーキテクチャ - 技術レイヤー分割より大切なモノ](https://zenn.dev/nuits_jp/articles/2025-04-30-easiest-clean-architecture)

ちなみに、以下のように `DbContext` のインターフェースを用意する方法も考えられます。

```csharp
public interface IApplicationDbContext
{
    DbSet<Order> Orders { get; }
}
```

ですが、`DbSet<T>` は EF Core の型なので、このインターフェースを定義した Application プロジェクトから EF Core を参照する必要があります。これでは当初の目的が達成できないので、今回は採用しませんでした。

## 注文一覧取得処理の実装

次に、冒頭で例に挙げた注文一覧を取得する処理を実装します。

取得する項目は注文番号、顧客名、明細の行数です。登録時に必要だった商品 ID や数量は使用しませんし、逆に登録時には顧客名を使用していません。

そこで、一覧の取得用に以下の型を定義します。

```csharp
public sealed record OrderListArgs(string? Keyword, int Limit);

public sealed record OrderSummary(
    Guid OrderId, string CustomerName, int LineCount);

public sealed record OrderListResult(IReadOnlyList<OrderSummary> Items);

public interface IOrderListQuery
{
    Task<OrderListResult> InvokeAsync(
        OrderListArgs args, CancellationToken ct);
}
```

こちらも Infrastructure で実装します。顧客名で絞り込んで、新しい注文から順に指定した件数分だけ取得します。

```csharp
public sealed class OrderListQuery(AppDbContext db) : IOrderListQuery
{
    public async Task<OrderListResult> InvokeAsync(
        OrderListArgs args, CancellationToken ct)
    {
        var orders = db.Orders.AsQueryable();

        if (!string.IsNullOrWhiteSpace(args.Keyword))
        {
            orders = orders.Where(o => o.Customer.Name.Contains(args.Keyword));
        }

        var items = await orders
            .OrderByDescending(o => o.CreatedAt)
            .ThenBy(o => o.Id)
            .Take(args.Limit)
            .Select(o => new OrderSummary(o.Id, o.Customer.Name, o.Items.Count))
            .ToListAsync(ct);

        return new OrderListResult(items);
    }
}
```

結局、`Items.Count` って書いてますね。

ただし、上記のコードでは `ToListAsync` を実行する前の `Select` 内で `o.Items.Count` を指定しています。この式が SQL に変換されれば DB 側で行数を集計するので、`Include` で明細をすべて取得する必要はありません。

もともと注文番号と顧客名のみを取得していた場合、取得処理の変更箇所は `OrderSummary` への `LineCount` の追加と、`Select` 内の `o.Items.Count` の追加の 2 箇所です。`Order` クラスや注文の登録処理には手を加えずに済みます。

## CQRS

登録を Command、参照を Query として、それぞれに必要なモデルを用意しました。いわゆる CQRS（Command Query Responsibility Segregation）です。

上記のコードを見ていただくとわかりますが、`OrderInsertCommand` と `OrderListQuery` はどちらも同じ `AppDbContext` を使用しています。接続先の DB も同じです。

[Microsoft Learn の CQRS パターン](https://learn.microsoft.com/ja-jp/azure/architecture/patterns/cqrs)でも、ひとつのデータストアを使う構成が紹介されています。今回の例では別の DB にデータを同期する処理も、イベントソーシングも使っていません。

例えば、注文一覧の SQL だけ手書きしたくなったら、`OrderListQuery` の中だけ書き換えれば済みます。登録は引き続き EF Core を使えます。

## ファイル構成

このような実装をすると当然ファイル数が増えます。

注文を 1 件取得する処理も含めると、Application と Infrastructure のファイル構成は以下のようになります。

```markdown
Application/
  Orders/
    OrderUseCase.cs
    Commands/
      IOrderInsertCommand.cs
      OrderInsertArgs.cs
      OrderItemArgs.cs
      OrderInsertResult.cs
    Queries/
      IOrderListQuery.cs
      OrderListArgs.cs
      OrderListResult.cs
      OrderSummary.cs
      IOrderGetQuery.cs
      OrderGetArgs.cs
      OrderGetResult.cs
Infrastructure/
  Orders/
    Commands/
      OrderInsertCommand.cs
    Queries/
      OrderListQuery.cs
      OrderGetQuery.cs
```

例えば、`Commands` や `Queries` の下に注文、顧客、商品とフォルダを作ると、注文に関する処理を追うのにそれぞれのフォルダを見に行く必要があります。今回は `Orders` の下に `Commands` と `Queries` を作りました。

今回は `IOrderRepository` に `InsertAsync`、`ListAsync`、`GetAsync` とメソッドを増やしていく代わりに、1 操作につき 1 インターフェースにしました。何をするかは型名に書いてあるので、メソッド名は全部 `InvokeAsync` です。

引数と戻り値に `Args` と `Result` を付けたのは、Controller で使う `Request`、`Response` と区別するためです。実装も EF Core を使うものしかなければ、わざわざ `EfOrderListQuery` と書かなくてもよさそうです。

`OrderUseCase` にも一覧と詳細の取得を追加すると、コンストラクターはこうなります。

```csharp
public sealed class OrderUseCase(
    IOrderInsertCommand insertCommand,
    IOrderListQuery listQuery,
    IOrderGetQuery getQuery)
{
    // CreateAsync は省略

    public Task<OrderListResult> GetListAsync(
        OrderListArgs args, CancellationToken ct)
        => listQuery.InvokeAsync(args, ct);

    public Task<OrderGetResult> GetAsync(
        OrderGetArgs args, CancellationToken ct)
        => getQuery.InvokeAsync(args, ct);
}
```

これが 10 個も 20 個も並ぶと、一覧取得のテストをするだけでも登録や削除の処理まで用意しないといけなくなります。ここまで増えるようであれば `OrderCreateUseCase` や `OrderSearchUseCase` といった具合に UseCase 自体を分けてもよいかなと思います。

## トランザクションの管理

例えば、注文を登録する際に商品の在庫を減らす必要があるとします。在庫を減らす Command を別途用意すると、UseCase の実装は以下のようになります。

```csharp
var result = await insertCommand.InvokeAsync(args, ct);
await decreaseStockCommand.InvokeAsync(args.Items, ct);
return result;
```

それぞれの Command で `SaveChangesAsync` を実行し、その都度コミットしている場合、2 行目を実行する時点で注文の登録は完了しています。

ここで在庫を減らす処理に失敗すると、注文だけが残ってしまいます。

注文と在庫を必ず一緒に更新するなら、ひとつの Command で両方を更新して、最後に 1 回だけ `SaveChangesAsync` を呼べば済みます。Command を分けておきたいなら、同じ `DbContext` に変更をためておいて、最後にまとめて保存できるように Application に `IUnitOfWork` を用意する方法もあります。

1 操作につき 1 インターフェースと書きましたが、テーブルごとに Command を用意する必要はありません。

逆に、注文一覧を CSV に出力する場合は、一覧を取得する `IOrderListQuery` と CSV に出力する `IOrderCsvExporter` に分けておくと、画面と CSV 出力で同じ Query を使用できます。

## おわりに

今回のサンプルでは、注文の登録時と一覧の取得時の両方で `Items.Count` を使用しています。

同じ明細の行数を取得する処理でも、登録時は明細が 0 行の注文を受け付けないという仕様があるので UseCase に書きました。一覧の取得時は SQL で行数を集計したいので、EF Core を使用している `OrderListQuery` に書いています。

今回のような規模の処理であれば、UseCase は従来のトランザクションスクリプトのままでも十分かなと思います。

DB への登録処理をインターフェースに切り出しただけでも、明細が 0 行の場合のテストをするのにわざわざ DB を用意しなくて済みますし。
