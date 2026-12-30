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

「クリーンアーキテクチャには興味があるけど、DDDはちょっと……」という方向けに、もう少し気軽に取り入れられるクリーンアーキテクチャを考えてみました。

例えば、入力内容をチェックして、問題がなければDBに登録するという処理があったとします。これを上から順番に書いていくと、いわゆるトランザクションスクリプトになります。

クリーンアーキテクチャを採用した場合、この書き方も変えないといけないのでしょうか。

今回は注文の登録処理を例に、トランザクションスクリプトのままクリーンアーキテクチャの依存関係のルールを満たせるか、C# で書いてみます。

## クリーンアーキテクチャと DDD

[クリーンアーキテクチャの同心円の図](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html)を見ると、一番内側にEntities、その外側にUse Casesと書いてあります。

このEntitiesに何を実装するかを考えたときに、注文を集約にして、注文番号を値オブジェクトにして、といった具合にDDDを取り入れる方法があります。

ですが、クリーンアーキテクチャを採用する上で必ずしもDDDを採用する必要はありません。上記の図で矢印が示しているのはソースコードの依存関係で、内側のコードから外側のコードを参照しないというルールがあります。

例えば、注文の登録にEntity Framework Core（以下EF Core）を使用するとします。UseCaseに直接`DbContext`を渡すと、UseCaseを実装するプロジェクトからEF Coreを参照する必要があります。

注文の明細に入力された数量が正しいかどうかをチェックするのに、EF Coreは必要ありません。ですが、`DbContext`をUseCaseのコンストラクターで受け取るようにすると、入力チェックだけをテストしたい場合でも`DbContext`を用意する必要があります。

そこで、注文を登録する手順はそのままにして、UseCaseからEF Coreへの参照をなくしてみます。

## トランザクションスクリプトを使った注文登録処理

登録画面では顧客と商品を選択し、商品ごとに数量を入力します。

注文を登録する際に顧客IDと明細の一覧を渡し、戻り値として注文IDを受け取るようにします。明細は商品IDと数量の2項目です。

まず、UseCaseを実装するApplicationプロジェクトに、注文を登録するためのインターフェースと引数、戻り値の型を定義します。DBに書き込む側なので、名前は`IOrderWriter`としました。

```csharp
public sealed record OrderItem(Guid ProductId, int Quantity);

public sealed record OrderInsertArgs(
    Guid CustomerId,
    IReadOnlyList<OrderItem> Items);

public sealed record OrderInsertResult(Guid OrderId);

public interface IOrderWriter
{
    Task<OrderInsertResult> InsertAsync(
        OrderInsertArgs args, CancellationToken ct);
}
```

`OrderInsertArgs`は注文登録処理の引数なので`Args`を付けていますが、明細はそのまま`OrderItem`としました。

DDDを採用するかどうかに関係なく、商品IDと数量をまとめて1行の注文明細として扱うのは、ごく普通のオブジェクト指向プログラミングの話かなと思います。

注文を登録する際に商品の在庫も減らすのであれば、在庫の更新に失敗したときは注文の登録も取り消したいところです。そこで、トランザクションの開始とコミットはUseCaseで管理します。

Applicationプロジェクトに以下のインターフェースを定義します。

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

`ITransactionFactory`をDIしておいて、トランザクションが必要になったところで`BeginAsync`を呼び出します。

今回は明細が1行もない場合や、数量が0以下の明細がある場合は登録できないようにします。

```csharp
public sealed class OrderUseCase(
    IOrderWriter orderWriter,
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

        var result = await orderWriter.InsertAsync(args, ct);

        await transaction.CommitAsync(ct);
        return result;
    }
}
```

明細の有無と数量をチェックして、問題がなければトランザクションを開始します。あとは注文を登録してコミットするだけです。

これって、よく見ると従来の[トランザクションスクリプト](https://martinfowler.com/eaaCatalog/transactionScript.html)なんですよね。

ちなみに、明細が0行の場合はトランザクションを開始する前に例外が発生します。`ITransactionFactory`と`IOrderWriter`にテスト用の実装を渡しておきます。これでDBを用意しなくても`BeginAsync`や`InsertAsync`が呼ばれていないことを確認できます。

### EF Core を使用した登録処理の実装

InfrastructureプロジェクトからApplicationプロジェクトを参照して、先ほどの`IOrderWriter`を実装します。

`AppDbContext`と、テーブルに対応するEF Coreのエンティティクラス`OrderEntity`、`OrderItemEntity`は用意できているものとします。ここでは注文IDを注文番号として使います。

```csharp
public sealed class OrderWriter(AppDbContext db) : IOrderWriter
{
    public async Task<OrderInsertResult> InsertAsync(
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

`IOrderWriter`が受け取るのは`OrderInsertArgs`で、`OrderEntity`への詰め替えは`OrderWriter`の中で済ませています。EF Coreのエンティティクラスは、Applicationプロジェクトには出てきません。

### 依存性逆転の原則（DIP）

Controllerから注文を登録する際の呼び出し順と、ソースコードの依存関係は以下のようになります。

| | 向き |
| --- | --- |
| 実行時の呼び出し | Presentation → Application → Infrastructure |
| ソースコードの依存 | Presentation → Application ← Infrastructure |

`OrderUseCase`が呼び出しているのは`IOrderWriter.InsertAsync`です。実行時には`OrderWriter`のメソッドが呼ばれますが、ApplicationからInfrastructureへのプロジェクト参照はありません。

`IOrderWriter`を使う側のApplicationプロジェクトにインターフェースを定義して、実装する側のInfrastructureプロジェクトから参照するようにしました。

ApplicationとInfrastructureの間だけ、呼び出し順と依存関係の矢印の向きが逆になっています。ここで依存性逆転の原則（DIP）を使っています。

依存性逆転の原則（DIP）の説明にあたっては、Atsushi Nakamuraさんの以下の記事を参考にしました。

[世界一わかりやすいクリーンアーキテクチャ - 技術レイヤー分割より大切なモノ](https://zenn.dev/nuits_jp/articles/2025-04-30-easiest-clean-architecture)

### IAppDbContext と Reader/Writer

ところで、インターフェースを挟むだけなら、以下のように`DbContext`のインターフェースを用意する方法も考えられます。

```csharp
public interface IAppDbContext
{
    DbSet<OrderEntity> Orders { get; }
    Task<int> SaveChangesAsync(CancellationToken ct);
}
```

操作ごとにメソッドを用意しなくてよいので、書く量は少なくて済みます。

ですが、`DbSet<T>`はEF Coreの型なので、このインターフェースを定義したApplicationプロジェクトからEF Coreを参照する必要があります。Infrastructureへのプロジェクト参照は切れていても、UseCaseがEF Coreに依存したままなんですよね。

そこで、UseCaseとEF Coreの間に、DBから読む側のReaderと書き込む側のWriterを置きます。先ほどの`IOrderWriter`がこのWriterです。Readerは後ほど注文の一覧を取得するところで使います。

| 方式 | Applicationに置くもの | ApplicationからEF Coreへの参照 |
| --- | --- | --- |
| `IAppDbContext` | `DbSet<T>`を公開するインターフェース | 必要 |
| Reader/Writer | 引数と戻り値が自前の型だけのインターフェース | 不要 |

どちらの実装もInfrastructureに置きますが、依存性を逆転させてEF Coreへの参照までなくせるのはReader/Writerの方です。

その分、インターフェースと引数、戻り値の型を書く手間は増えます。EF Coreへの参照は許容すると割り切れるなら、`IAppDbContext`も現実的な落としどころかもしれません。今回はUseCaseからEF Coreへの参照をなくすのが目的なので、Reader/Writerを採用します。

なお、`IDbReader`と`IDbWriter`を1組だけ用意してすべてのDB操作を集めると、どんどん大きくなってしまいます。`IOrderReader`、`IOrderWriter`といった具合に、注文や在庫などの単位で分けておくのがよいかなと思います。

## ユースケース単位でのトランザクション管理

実は今回の注文登録処理では`SaveChangesAsync`を1回しか呼んでいないので、わざわざ自分でトランザクションを開始する必要はありません。SQL Serverの場合、デフォルトでEF Coreが`SaveChangesAsync` 1回分の変更を1つのトランザクションにまとめてくれます。

今回はこのあと在庫の更新処理も追加するので、先ほどの`CreateAsync`で明示的にトランザクションを開始しています。この場合、`OrderWriter`で`SaveChangesAsync`を呼び出しても、まだコミットされません。

`ITransactionFactory`と`ITransaction`もInfrastructureプロジェクトで実装します。EF Coreの`IDbContextTransaction`を使用するので、`Microsoft.EntityFrameworkCore.Storage`名前空間をインポートしておきます。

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

ASP.NET Coreの場合、`Program.cs`で以下のようにDIコンテナーに登録します。今回はSQL Serverを使用するものとし、接続文字列の取得処理は省略しています。

```csharp
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString));

builder.Services.AddScoped<ITransactionFactory, TransactionFactory>();
builder.Services.AddScoped<IOrderWriter, OrderWriter>();
builder.Services.AddScoped<OrderUseCase>();
```

`AddDbContext`で登録した`AppDbContext`のライフタイムはデフォルトでScopedです。同一リクエスト内で同じDIスコープから解決した`TransactionFactory`と`OrderWriter`には、同じ`AppDbContext`のインスタンスが渡されます。

一方、`ITransaction`自体はDIコンテナーに登録していません。`CreateAsync`を呼び出すたびに、入力チェックのあとでトランザクションを開始し、メソッドを抜ける際に`await using`で破棄するようにしています。

なお、先ほどの依存関係の表でPresentationと記載したのはControllerの部分です。DIコンテナーに実装クラスを登録する`Program.cs`からはInfrastructureも参照しています。

### 在庫の更新処理を追加する

では、注文を登録した分だけ商品の在庫を減らす処理を追加してみます。

在庫を減らす`DecreaseAsync`を持つ`IStockWriter`を用意します。これを`OrderUseCase`のコンストラクターで受け取るようにして、先ほどの`CreateAsync`の入力チェック以降を以下のように変更します。

```csharp
await using var transaction = await transactionFactory.BeginAsync(ct);

var result = await orderWriter.InsertAsync(args, ct);
await stockWriter.DecreaseAsync(args.Items, ct);

await transaction.CommitAsync(ct);
return result;
```

追加したのは在庫を減らす処理の1行だけです。

ここでは`IStockWriter`の実装も注文の登録と同じ`AppDbContext`を使用し、それぞれのWriter内で`SaveChangesAsync`を呼び出しています。

在庫を減らす前に今の在庫数を取得する場合も、Readerではなく`IStockWriter`の実装の中で取得します。更新のための取得なので、書き込む側にまとめておきます。

仮に在庫が足りずに`stockWriter.DecreaseAsync`で例外が発生した場合、注文のINSERT文はすでに実行されています。ですが、`CommitAsync`は呼ばれず、`await using`でトランザクションが破棄される際に注文の登録もロールバックされます。

注文の登録だけでよいのか、在庫の更新まで成功して初めて注文を受け付けたことにするのかは、注文を登録する側の都合です。なので、どこまでを1つのトランザクションに含めるかはUseCaseで決めることにしました。

今回は注文と在庫でWriterを2つに分けましたが、テーブルごとにWriterを用意する必要はありません。注文と注文明細のように、いつも一緒に書き込むものは1つのWriterにまとめています。

## CQRS

ここまでは注文の登録処理のみを扱ってきました。次に、登録した注文を一覧画面に表示する場合を考えてみます。

一覧画面に表示する項目は注文番号と顧客名の2項目です。

ここで、一覧画面に注文ごとの明細の行数も表示してほしいという要望があったとします。

SQLであれば明細をCOUNTして取得する項目を1つ増やせば済みますが、仮に登録と一覧の取得で同じ`Order`クラスを使用するとしたら、少し悩みます。

`Order`クラスに`LineCount`プロパティを追加することも考えられますが、そもそも明細のコレクションを持っているので`Items.Count`で取得できそうです。

ですが、行数を取得するためだけに明細をすべて取得するのはあまりやりたくありません。

取得する項目は注文番号、顧客名、明細の行数です。登録時に必要だった商品IDや数量は使用しませんし、逆に登録時には顧客名を使用していません。

そこで、更新（Command）と参照（Query）でそれぞれ必要なモデルを用意します。更新はWriter、参照はReaderが受け持ちます。いわゆるCQRS（Command Query Responsibility Segregation）です。

クリーンアーキテクチャを採用する上でCQRSも必須ではありません。今回は登録時と一覧取得時で扱う項目が異なるので、分けてみました。Repositoryパターンを採用すると一気にDDDっぽくなるので、それを避けるためでもあります。

### 注文一覧取得処理の実装

そこで、一覧の取得用に以下の型を定義します。

```csharp
public sealed record OrderListArgs(string? Keyword, int Limit);

public sealed record OrderSummary(
    Guid OrderId, string CustomerName, int LineCount);

public sealed record OrderListResult(IReadOnlyList<OrderSummary> Items);

public interface IOrderReader
{
    Task<OrderListResult> GetListAsync(
        OrderListArgs args, CancellationToken ct);
}
```

Readerが返すのはEF Coreのエンティティではなく、一覧画面に必要な項目だけを持つ型です。

こちらもInfrastructureで実装します。顧客名で絞り込んで、新しい注文から順に指定した件数分だけ取得します。

```csharp
public sealed class OrderReader(AppDbContext db) : IOrderReader
{
    public async Task<OrderListResult> GetListAsync(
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

結局、`Items.Count`って書いてますね。

上記のコードでは`Select`までがクエリの組み立てで、実際にSQLが実行されるのは`ToListAsync`を呼び出したときです。

`o.Items.Count`がSQLの`COUNT`に変換される場合、明細の行数はDB側で集計されます。アプリケーションが取得するのは注文番号、顧客名、明細の行数の3項目だけで、明細そのものは取得されません。

もともと注文番号と顧客名のみを取得していた場合、取得処理の変更箇所は`OrderSummary`への`LineCount`の追加と、`Select`内の`o.Items.Count`の追加の2箇所です。`OrderEntity`クラスや注文の登録処理には手を加えずに済みます。

`OrderWriter`と`OrderReader`はどちらも同じ`AppDbContext`を使用しています。接続先のDBも同じです。

[Microsoft Learn の CQRS パターン](https://learn.microsoft.com/ja-jp/azure/architecture/patterns/cqrs)でも、ひとつのデータストアを使う構成が紹介されています。今回の例では別のDBにデータを同期する処理も、イベントソーシングも使っていません。

例えば、注文一覧のSQLだけ手書きしたくなったら、`OrderReader.GetListAsync`の中だけDapperなどに書き換えれば済みます。登録は引き続きEF Coreを使えます。

また、注文一覧をCSVに出力する場合は、一覧を取得する`IOrderReader`とCSV出力用の`IOrderCsvExporter`を分けておきます。そうすると、画面とCSV出力で同じ取得処理を使用できます。

### GoF の Command パターンとの違い

Commandと聞くと、[GoFのCommandパターン](https://ja.wikipedia.org/wiki/Command_%E3%83%91%E3%82%BF%E3%83%BC%E3%83%B3)を思い浮かべる方もいるかもしれません。名前は同じですが、CQRSのCommandとは別物です。

| | GoFのCommand | CQRSのCommand |
| --- | --- | --- |
| 表すもの | 処理の呼び出しをオブジェクトにしたもの | 「注文を登録したい」といった更新の要求 |
| 持つもの | 処理に必要なデータと`Execute()` | データのみ |
| 実行する人 | Command自身（または処理を任された別のオブジェクト） | 別に用意したHandler |

CQRSのCommandをC#で書く場合、値を書き換えない`record`にして、処理はHandlerに書くことが多いです。今回の例だと、`OrderInsertArgs`がCommand、`OrderUseCase.CreateAsync`がHandlerにあたります。

データと処理を分けておくと、DIコンテナーと相性がよいです。

仮に`OrderInsertArgs`自身に登録処理を書くと、Controllerで`new`するときに`IOrderWriter`や`ITransactionFactory`まで渡さないといけなくなります。データだけならリクエストの値を詰めるだけで済み、処理に必要なものはDIコンテナーがHandlerに渡してくれます。

## ファイル構成

操作ごとに引数と戻り値の型を分けると当然ファイル数が増えます。

注文を1件取得する処理も含めると、ApplicationとInfrastructureのファイル構成は以下のようになります。ここでは在庫の更新処理は省略しています。

```markdown
Application/
  Transactions/
    ITransactionFactory.cs
    ITransaction.cs
  Orders/
    OrderItem.cs
    OrderUseCase.cs
    IOrderReader.cs
    IOrderWriter.cs
    Commands/
      OrderInsertArgs.cs
      OrderInsertResult.cs
    Queries/
      OrderListArgs.cs
      OrderListResult.cs
      OrderSummary.cs
      OrderGetArgs.cs
      OrderGetResult.cs
Infrastructure/
  Transactions/
    TransactionFactory.cs
    Transaction.cs
  Orders/
    OrderReader.cs
    OrderWriter.cs
```

例えば、`Commands`や`Queries`の下に注文、顧客、商品とフォルダを作ると、注文に関する処理を追うのにそれぞれのフォルダを見に行く必要があります。今回は`Orders`の下に`Commands`と`Queries`を作りました。

今回は`IOrderRepository`に登録と取得をまとめる代わりに、`IOrderReader`と`IOrderWriter`に分けました。それでもメソッドが増えてきたら、機能の単位でさらに分けてもよいかなと思います。

引数と戻り値に`Args`と`Result`を付けたのは、Controllerで使う`Request`、`Response`と区別するためです。実装もEF Coreを使うものしかなければ、わざわざ`EfOrderReader`と書かなくてもよさそうです。

`OrderUseCase`にも一覧と詳細の取得を追加すると、コンストラクターはこうなります。

```csharp
public sealed class OrderUseCase(
    IOrderWriter orderWriter,
    IOrderReader orderReader,
    ITransactionFactory transactionFactory)
{
    // CreateAsync は省略

    public Task<OrderListResult> GetListAsync(
        OrderListArgs args, CancellationToken ct)
        => orderReader.GetListAsync(args, ct);

    public Task<OrderGetResult> GetAsync(
        OrderGetArgs args, CancellationToken ct)
        => orderReader.GetAsync(args, ct);
}
```

一覧取得のテストをするだけでも、使わない`IOrderWriter`や`ITransactionFactory`まで用意しないといけません。操作が10個、20個と増えるようであれば`OrderCreateUseCase`や`OrderSearchUseCase`といった具合にUseCase自体を分けてもよいかなと思います。

### 1ユースケースを1ファイルにまとめる

UseCaseを分けると、今度は引数、戻り値、UseCaseで3ファイルになります。注文の登録を追うだけなのに、ファイルを行ったり来たりするのはちょっと面倒なんですよね。

C#の場合、`static class`に型を入れ子にして、1ユースケースを1ファイルにまとめる方法があります。コードを機能ごとに分けるので、Vertical Sliceと呼ばれる考え方に近い構成です。

先ほどの注文の登録処理をまとめると、以下のようになります。在庫の更新処理は省略しています。

```csharp
public static class CreateOrder
{
    public sealed record Command(
        Guid CustomerId,
        IReadOnlyList<OrderItem> Items);

    public sealed record Result(Guid OrderId);

    public sealed class Handler(
        IOrderWriter orderWriter,
        ITransactionFactory transactionFactory)
    {
        public async Task<Result> HandleAsync(
            Command command, CancellationToken ct)
        {
            if (command.Items.Count == 0)
            {
                throw new ArgumentException("明細を入力してください。");
            }

            if (command.Items.Any(item => item.Quantity <= 0))
            {
                throw new ArgumentException("数量は1以上で入力してください。");
            }

            await using var transaction = await transactionFactory.BeginAsync(ct);

            var result = await orderWriter.InsertAsync(command, ct);

            await transaction.CommitAsync(ct);
            return result;
        }
    }
}
```

`OrderInsertArgs`が`CreateOrder.Command`、`OrderInsertResult`が`CreateOrder.Result`に変わっただけで、処理の中身は同じです。`IOrderWriter`の引数と戻り値も、この型に合わせて変更します。

```csharp
public interface IOrderWriter
{
    Task<CreateOrder.Result> InsertAsync(
        CreateOrder.Command command, CancellationToken ct);
}
```

外側の`CreateOrder`は型をまとめるための入れ物なので、`static`にして`new`できないようにしておきます。DIコンテナーに登録するのは`CreateOrder.Handler`です。

一覧の取得も同じように、`Query`、`Result`、`Handler`を`ListOrders`にまとめられます。参照だけなら、HandlerごとInfrastructureに置いてSQLを直接書く、という割り切り方もあります。

どこまでを1ファイルにまとめるかは、規模によって変わります。

| まとめ方 | 向いている場面 | 気になるところ |
| --- | --- | --- |
| 1ユースケース1ファイル | 複数人で並行して開発する | ユースケースの数だけファイルが増える |
| 1エンティティ1ファイル | 操作が少ない小規模なアプリ | 操作が増えるとファイルが大きくなり、変更も衝突しやすい |

迷ったら、まずは1ユースケース1ファイルでよいかなと思います。

ひとつ注意したいのが、`Command`や`Result`をそのままAPIの引数や戻り値に使う場合です。Swashbuckleはデフォルトで外側のクラス名を含まない型名をスキーマ名に使うので、`CreateOrder.Result`と`ListOrders.Result`があると名前が衝突します。

その場合は、`CustomSchemaIds`で外側のクラス名も含めるようにします。

```csharp
builder.Services.AddSwaggerGen(options =>
    options.CustomSchemaIds(type => type.FullName?.Replace("+", ".")));
```

今回のようにControllerで使う`Request`、`Response`を別に用意して、名前も重複していなければ、この設定は必要ありません。

## おわりに

今回、注文の登録処理をクリーンアーキテクチャで実装してみましたが、明細をチェックして、注文を登録して、コミットするという処理の流れは従来のトランザクションスクリプトのままです。

`OrderUseCase`を見ても、注文の登録にEF Coreを使っているかどうかはわかりません。DBの読み書きとトランザクションの操作をインターフェースに切り出したので、入力チェックのテストをするのに`DbContext`を用意する必要もなくなりました。

クリーンアーキテクチャに興味はあるけどDDDはちょっと……という方は、まずは普段書いている処理の依存関係を見直すところから始めてもよいかなと思います。
