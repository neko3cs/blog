---
Title: DDDに頼らないクリーンアーキテクチャ入門
Category:
- 設計
- CleanArchitecture
- C#
- .NET
- DDD
Date: 2026-12-22T15:40:00+09:00
URL: https://blog.neko3cs.net/entry/clean-architecture-without-ddd
---

## はじめに

「クリーンアーキテクチャには興味があるけど、DDD はちょっと……」という方向けに、もう少し気軽に取り入れられるクリーンアーキテクチャを考えてみました。

例えば、入力内容をチェックして、問題がなければ DB に登録するという処理があったとします。これを上から順番に書いていくと、いわゆるトランザクションスクリプトになります。

クリーンアーキテクチャを採用した場合、この書き方も変えないといけないのでしょうか。

今回は注文の登録処理を例に、トランザクションスクリプトのままクリーンアーキテクチャの依存関係のルールを満たせるか、C# で書いてみます。

## クリーンアーキテクチャと DDD

[クリーンアーキテクチャの同心円の図](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)を見ると、一番内側に Entities、その外側に Use Cases と書いてあります。

この Entities に何を実装するかを考えたときに、注文を集約にして、注文番号を値オブジェクトにして、といった具合に DDD を取り入れる方法があります。

ですが、クリーンアーキテクチャを採用する上で DDD は必須ではありません。上記の図で矢印が示しているのはソースコードの依存関係で、内側のコードから外側のコードを参照しないというルールがあります。

例えば、注文の登録に Entity Framework Core（以下 EF Core）を使用する場合、UseCase に直接 `DbContext` を渡すと、UseCase を実装するプロジェクトから EF Core を参照する必要があります。

注文の明細に入力された数量が正しいかどうかをチェックするのに、EF Core は必要ありません。ですが、`DbContext` を UseCase のコンストラクターで受け取るようにすると、入力チェックだけをテストしたい場合でも `DbContext` を用意する必要があります。

そこで、注文を登録する手順はそのままにして、UseCase から EF Core への参照をなくしてみます。

## トランザクションスクリプトを使った注文登録処理

登録画面では顧客と商品を選択し、商品ごとに数量を入力します。

注文を登録する際に顧客 ID と明細の一覧を渡し、戻り値として注文 ID を受け取るようにします。明細は商品 ID と数量の 2 項目です。

まず、UseCase を実装する Application プロジェクトに、注文を登録するためのインターフェースと引数、戻り値の型を定義します。

```csharp
public sealed record OrderItem(Guid ProductId, int Quantity);

public sealed record OrderInsertArgs(
    Guid CustomerId,
    IReadOnlyList<OrderItem> Items);

public sealed record OrderInsertResult(Guid OrderId);

public interface IOrderInsertCommand
{
    Task<OrderInsertResult> ExecuteAsync(
        OrderInsertArgs args, CancellationToken ct);
}
```

`OrderInsertArgs` は注文登録処理の引数なので `Args` を付けていますが、明細はそのまま `OrderItem` としました。

DDD を採用するかどうかに関係なく、商品 ID と数量をまとめて 1 行の注文明細として扱うのは、ごく普通のオブジェクト指向プログラミングの話かなと思います。

注文を登録する際に商品の在庫も減らすのであれば、在庫の更新に失敗したときは注文の登録も取り消したいところです。そこで、トランザクションの開始とコミットは UseCase に書くことにします。

Application プロジェクトに以下のインターフェースを定義します。

```csharp
public interface ITransactionFactory
{
    Task<ITransaction> BeginAsync(CancellationToken ct);
}

public interface ITransaction : IAsyncDisposable
{
    Task CommitAsync(CancellationToken ct);
    Task RollbackAsync(CancellationToken ct);
}
```

`ITransactionFactory` を DI しておいて、トランザクションが必要になったところで `BeginAsync` を呼び出します。

今回は明細が 1 行もない場合や、数量が 0 以下の明細がある場合は登録できないようにします。

```csharp
public sealed class OrderUseCase(
    IOrderInsertCommand insertCommand,
    ITransactionFactory transactionFactory)
{
    public async Task<OrderInsertResult> CreateAsync(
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

        await using var transaction = await transactionFactory.BeginAsync(ct);

        var result = await insertCommand.ExecuteAsync(args, ct);

        await transaction.CommitAsync(ct);
        return result;
    }
}
```

明細の有無と数量をチェックして、問題がなければトランザクションを開始します。あとは注文を登録してコミットするだけです。

これって、よく見ると従来の[トランザクションスクリプト](https://martinfowler.com/eaaCatalog/transactionScript.html)なんですよね。

ちなみに、明細が 0 行の場合はトランザクションを開始する前に例外が発生します。`ITransactionFactory` と `IOrderInsertCommand` にテスト用の実装を渡しておけば、DB を用意しなくても `BeginAsync` や `ExecuteAsync` が呼ばれていないことを確認できます。

### EF Core を使用した登録処理の実装

Infrastructure プロジェクトから Application プロジェクトを参照して、先ほどの `IOrderInsertCommand` を実装します。

`AppDbContext` と、テーブルに対応する EF Core のエンティティクラス `OrderEntity`、`OrderItemEntity` は用意できているものとします。ここでは注文 ID を注文番号として使います。

```csharp
public sealed class OrderInsertCommand(AppDbContext db) : IOrderInsertCommand
{
    public async Task<OrderInsertResult> ExecuteAsync(
        OrderInsertArgs args, CancellationToken ct)
    {
        var order = new OrderEntity
        {
            Id = Guid.NewGuid(),
            CreatedAt = DateTimeOffset.UtcNow,
            CustomerId = args.CustomerId,
            Items = args.Items.Select(item => new OrderItemEntity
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

### 依存性逆転の原則（DIP）

Controller から注文を登録する際の呼び出し順と、ソースコードの依存関係は以下のようになります。

| | 向き |
| --- | --- |
| 実行時の呼び出し | Presentation → Application → Infrastructure |
| ソースコードの依存 | Presentation → Application ← Infrastructure |

`OrderUseCase` が呼び出しているのは `IOrderInsertCommand.ExecuteAsync` です。実行時には `OrderInsertCommand` のメソッドが呼ばれますが、Application から Infrastructure へのプロジェクト参照はありません。

`IOrderInsertCommand` を使う側の Application プロジェクトにインターフェースを定義して、実装する側の Infrastructure プロジェクトから参照するようにしました。

Application と Infrastructure の間だけ、呼び出し順と依存関係の矢印の向きが逆になっています。ここで依存性逆転の原則（DIP）を使っています。

依存性逆転の原則（DIP）の説明にあたっては、Atsushi Nakamura さんの以下の記事を参考にしました。

[世界一わかりやすいクリーンアーキテクチャ - 技術レイヤー分割より大切なモノ](https://zenn.dev/nuits_jp/articles/2025-04-30-easiest-clean-architecture)

ちなみに、以下のように `DbContext` のインターフェースを用意する方法も考えられます。

```csharp
public interface IApplicationDbContext
{
    DbSet<OrderEntity> Orders { get; }
}
```

ですが、`DbSet<T>` は EF Core の型なので、このインターフェースを定義した Application プロジェクトから EF Core を参照する必要があります。これでは当初の目的が達成できないので、今回は採用しませんでした。

## ユースケース単位でのトランザクション管理

実は今回の注文登録処理では `SaveChangesAsync` を 1 回しか呼んでいないので、わざわざ自分でトランザクションを開始する必要はありません。SQL Server の場合、デフォルトで EF Core が `SaveChangesAsync` 1 回分の変更を 1 つのトランザクションにまとめてくれます。

今回はこのあと在庫の更新処理も追加するので、先ほどの `CreateAsync` で明示的にトランザクションを開始しています。この場合、`OrderInsertCommand` で `SaveChangesAsync` を呼び出しても、まだコミットされません。

`ITransactionFactory` と `ITransaction` も Infrastructure プロジェクトで実装します。EF Core の `IDbContextTransaction` を使用するので、`Microsoft.EntityFrameworkCore.Storage` 名前空間をインポートしておきます。

```csharp
public sealed class TransactionFactory(AppDbContext db) : ITransactionFactory
{
    public async Task<ITransaction> BeginAsync(CancellationToken ct)
    {
        var transaction = await db.Database.BeginTransactionAsync(ct);
        return new Transaction(transaction);
    }
}

public sealed class Transaction(IDbContextTransaction transaction) : ITransaction
{
    public Task CommitAsync(CancellationToken ct)
        => transaction.CommitAsync(ct);

    public Task RollbackAsync(CancellationToken ct)
        => transaction.RollbackAsync(ct);

    public ValueTask DisposeAsync()
        => transaction.DisposeAsync();
}
```

ASP.NET Core の場合、`Program.cs` で以下のように DI コンテナーに登録します。今回は SQL Server を使用するものとし、接続文字列の取得処理は省略しています。

```csharp
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString));

builder.Services.AddScoped<ITransactionFactory, TransactionFactory>();
builder.Services.AddScoped<IOrderInsertCommand, OrderInsertCommand>();
builder.Services.AddScoped<OrderUseCase>();
```

`AddDbContext` で登録した `AppDbContext` のライフタイムはデフォルトで Scoped です。同一リクエスト内で同じ DI スコープから解決した `TransactionFactory` と `OrderInsertCommand` には、同じ `AppDbContext` のインスタンスが渡されます。

一方、`ITransaction` 自体は DI コンテナーに登録していません。`CreateAsync` を呼び出すたびに、入力チェックのあとでトランザクションを開始し、メソッドを抜ける際に `await using` で破棄するようにしています。

なお、先ほどの依存関係の表で Presentation と記載したのは Controller の部分です。DI コンテナーに実装クラスを登録する `Program.cs` からは Infrastructure も参照しています。

### 在庫の更新処理を追加する

では、注文を登録した分だけ商品の在庫を減らす処理を追加してみます。

在庫を減らす `IDecreaseStockCommand` を `OrderUseCase` のコンストラクターで受け取るようにして、先ほどの `CreateAsync` の入力チェック以降を以下のように変更します。

```csharp
await using var transaction = await transactionFactory.BeginAsync(ct);

var result = await insertCommand.ExecuteAsync(args, ct);
await decreaseStockCommand.ExecuteAsync(args.Items, ct);

await transaction.CommitAsync(ct);
return result;
```

追加したのは在庫を減らす処理の 1 行だけです。

ここでは在庫を減らす Command も注文の登録と同じ `AppDbContext` を使用し、それぞれの Command 内で `SaveChangesAsync` を呼び出しています。

仮に在庫が足りずに `decreaseStockCommand.ExecuteAsync` で例外が発生した場合、注文の INSERT 文はすでに実行されています。ですが、`CommitAsync` は呼ばれず、`await using` でトランザクションが破棄される際に注文の登録もロールバックされます。

注文の登録だけでよいのか、在庫の更新まで成功して初めて注文を受け付けたことにするのかは、注文を登録する側の都合です。なので、どこまでを 1 つのトランザクションに含めるかは UseCase に書くことにしました。

今回は説明のために Command を 2 つに分けましたが、1 操作につき 1 インターフェースといっても、テーブルごとに Command を用意する必要はありません。

## CQRS

ここまでは注文の登録処理のみを扱ってきました。次に、登録した注文を一覧画面に表示する場合を考えてみます。

一覧画面に表示する項目は注文番号と顧客名の 2 項目です。

ここで、一覧画面に注文ごとの明細の行数も表示してほしいという要望があったとします。

SQL であれば明細を COUNT して取得する項目を 1 つ増やせば済みますが、仮に登録と一覧の取得で同じ `Order` クラスを使用するとしたら、少し悩みます。

`Order` クラスに `LineCount` プロパティを追加することも考えられますが、そもそも明細のコレクションを持っているので `Items.Count` で取得できそうです。

ですが、行数を取得するためだけに明細をすべて取得するのはあまりやりたくありません。

取得する項目は注文番号、顧客名、明細の行数です。登録時に必要だった商品 ID や数量は使用しませんし、逆に登録時には顧客名を使用していません。

そこで、更新用の Command と参照用の Query でそれぞれ必要なモデルを用意します。いわゆる CQRS（Command Query Responsibility Segregation）です。

クリーンアーキテクチャを採用する上で CQRS も必須ではありません。今回は登録時と一覧取得時で扱う項目が異なるので、分けてみました。Repository パターンを採用すると一気に DDD っぽくなるので、それを避けるためでもあります。

### 注文一覧取得処理の実装

そこで、一覧の取得用に以下の型を定義します。

```csharp
public sealed record OrderListArgs(string? Keyword, int Limit);

public sealed record OrderSummary(
    Guid OrderId, string CustomerName, int LineCount);

public sealed record OrderListResult(IReadOnlyList<OrderSummary> Items);

public interface IOrderListQuery
{
    Task<OrderListResult> ExecuteAsync(
        OrderListArgs args, CancellationToken ct);
}
```

こちらも Infrastructure で実装します。顧客名で絞り込んで、新しい注文から順に指定した件数分だけ取得します。

```csharp
public sealed class OrderListQuery(AppDbContext db) : IOrderListQuery
{
    public async Task<OrderListResult> ExecuteAsync(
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

上記のコードでは `Select` までがクエリの組み立てで、実際に SQL が実行されるのは `ToListAsync` を呼び出したときです。

`o.Items.Count` が SQL の `COUNT` に変換される場合、明細の行数は DB 側で集計されます。アプリケーションが取得するのは注文番号、顧客名、明細の行数の 3 項目だけで、明細そのものは取得されません。

もともと注文番号と顧客名のみを取得していた場合、取得処理の変更箇所は `OrderSummary` への `LineCount` の追加と、`Select` 内の `o.Items.Count` の追加の 2 箇所です。`OrderEntity` クラスや注文の登録処理には手を加えずに済みます。

`OrderInsertCommand` と `OrderListQuery` はどちらも同じ `AppDbContext` を使用しています。接続先の DB も同じです。

[Microsoft Learn の CQRS パターン](https://learn.microsoft.com/ja-jp/azure/architecture/patterns/cqrs)でも、ひとつのデータストアを使う構成が紹介されています。今回の例では別の DB にデータを同期する処理も、イベントソーシングも使っていません。

例えば、注文一覧の SQL だけ手書きしたくなったら、`OrderListQuery` の中だけ書き換えれば済みます。登録は引き続き EF Core を使えます。

また、注文一覧を CSV に出力する場合は、一覧を取得する `IOrderListQuery` と CSV に出力する `IOrderCsvExporter` に分けておくと、画面と CSV 出力で同じ Query を使用できます。

## ファイル構成

Command と Query を操作ごとに分けると当然ファイル数が増えます。

注文を 1 件取得する処理も含めると、Application と Infrastructure のファイル構成は以下のようになります。ここでは在庫の更新処理は省略しています。

```markdown
Application/
  Transactions/
    ITransactionFactory.cs
    ITransaction.cs
  Orders/
    OrderItem.cs
    OrderUseCase.cs
    Commands/
      IOrderInsertCommand.cs
      OrderInsertArgs.cs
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
  Transactions/
    TransactionFactory.cs
    Transaction.cs
  Orders/
    Commands/
      OrderInsertCommand.cs
    Queries/
      OrderListQuery.cs
      OrderGetQuery.cs
```

例えば、`Commands` や `Queries` の下に注文、顧客、商品とフォルダを作ると、注文に関する処理を追うのにそれぞれのフォルダを見に行く必要があります。今回は `Orders` の下に `Commands` と `Queries` を作りました。

今回は `IOrderRepository` に `InsertAsync`、`ListAsync`、`GetAsync` とメソッドを増やしていく代わりに、1 操作につき 1 インターフェースにしました。何をするかは型名に書いてあるので、メソッド名は全部 `ExecuteAsync` です。

引数と戻り値に `Args` と `Result` を付けたのは、Controller で使う `Request`、`Response` と区別するためです。実装も EF Core を使うものしかなければ、わざわざ `EfOrderListQuery` と書かなくてもよさそうです。

`OrderUseCase` にも一覧と詳細の取得を追加すると、コンストラクターはこうなります。

```csharp
public sealed class OrderUseCase(
    IOrderInsertCommand insertCommand,
    IOrderListQuery listQuery,
    IOrderGetQuery getQuery,
    ITransactionFactory transactionFactory)
{
    // CreateAsync は省略

    public Task<OrderListResult> GetListAsync(
        OrderListArgs args, CancellationToken ct)
        => listQuery.ExecuteAsync(args, ct);

    public Task<OrderGetResult> GetAsync(
        OrderGetArgs args, CancellationToken ct)
        => getQuery.ExecuteAsync(args, ct);
}
```

これが 10 個も 20 個も並ぶと、一覧取得のテストをするだけでも登録や削除の処理まで用意しないといけなくなります。ここまで増えるようであれば `OrderCreateUseCase` や `OrderSearchUseCase` といった具合に UseCase 自体を分けてもよいかなと思います。

## おわりに

今回、注文の登録処理をクリーンアーキテクチャで実装してみましたが、明細をチェックして、注文を登録して、コミットするという処理の流れは従来のトランザクションスクリプトのままです。

`OrderUseCase` を見ても、注文の登録に EF Core を使っているかどうかはわかりません。DB への登録処理とトランザクションの操作をインターフェースに切り出したので、入力チェックのテストをするのに `DbContext` を用意する必要もなくなりました。

クリーンアーキテクチャに興味はあるけど DDD はちょっと……という方は、まずは普段書いている処理の依存関係を見直すところから始めてもよいかなと思います。
