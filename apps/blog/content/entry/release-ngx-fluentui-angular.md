---
Title: Fluent 2準拠のAngular向けUIライブラリ、ngx-fluentui-angularを作りました
Category:
- Angular
- TypeScript
- 個人開発
Date: 2026-12-20T21:25:23+09:00
URL: https://blog.neko3cs.net/entry/release-ngx-fluentui-angular
---

## はじめに

MicrosoftのFluent 2 Design Systemに沿ったAngular向けUIライブラリ、`@neko3cs/ngx-fluentui-angular`を作りました。`@fluentui/react-components` v9の仕様をベースにしています。まずはv0.1.0を公開しました。

https://github.com/neko3cs/ngx-fluentui-angular

https://www.npmjs.com/package/@neko3cs/ngx-fluentui-angular

https://neko3cs.github.io/ngx-fluentui-angular/

個人で作っている非公式のコミュニティプロジェクトなので、MicrosoftやGoogleとは提携していません。

元々は、別に作っている[FP-Studio](https://github.com/neko3cs/FP-Studio)というTauriアプリを、UIデザインを変えずにAngularへ移行したかったんです。今はReactと`@fluentui/react-components`で作っています。

ところが、Microsoft公式が対応しているのはReact版とWeb Components版だけです。コミュニティのプロジェクトも探してみたんですけど、Angularと`@fluentui/react-components`の両方に追従できているものは見つかりませんでした。

- 公式の`@fluentui/react-components` v9はReact向けなので、Angularからはそのまま使えない
- 公式の`@fluentui/web-components` v3は基本部品が中心で、TableやDrawer、Toast、DatePickerなど業務画面でよく使う部品が足りない
- コミュニティ製の`ngx-fluent-design`はFluent 1世代がベースで、独自のSCSSパレット構成になっている

デザインシステムを入れる一番の理由って、自分でCSSを書かずに画面を組めることだと思っています。部品が足りなくてその都度CSSを足すことになると、ちょっと本末転倒なんですよね。

それなら、公式の`@fluentui/tokens`を使って自分で作ってしまおうと思いました。

## いま使えるもの（v0.1.0）

初回リリースはMVPとして、テーマ基盤と基本の5コンポーネントに絞っています。Angular 22（`^22.3.0`）向けで、ZonelessやSSR/Hydration/Prerenderingに対応しています。

セカンダリエントリーポイントをコンポーネントごとに分けたので、使う部品だけ取り込めます。

| エントリーポイント | 主な公開シンボル | Signal Forms |
| :--- | :--- | :--- |
| `/theme` | `provideFluentTheme`, `FluentThemeService`, `FluentProvider`, `FluentOverlayTheme`, `bindFluentOverlayTheme` | — |
| `/button` | `FuiButton`, `FuiButtonIcon` | — |
| `/field` | `FuiField`, `FUI_FIELD_CONTEXT`, 各種スロット用ディレクティブ | コントロールをラップして併用 |
| `/input` | `FuiInput`, `FuiInputContentBefore`, `FuiInputContentAfter` | `FormValueControl<string>` |
| `/checkbox` | `FuiCheckbox` | `FormCheckboxControl` |
| `/dropdown` | `FuiDropdown`, `FuiOption` | `FormValueControl<string>` |
| `/core` | `FUI_VERSION` | — |

Light/Darkテーマの切り替えやSignal Formsのバリデーションは、GitHub Pagesに置いたライブデモで試せます。

![ライブデモの画面（Buttonコンポーネント）](/images/20261220/001.png)

## 設計で決めたこと

作り始める前に、大きな方針を4つのADR（`docs/adr/`）として残しました。ここを読めば、どんな作りのライブラリかはだいたい分かるかなと思います。

### Web Componentsのラッパーにせず、Light DOMで統一する

最初は`@fluentui/web-components`を薄くラップする案や、足りない部品だけAngularで作るハイブリッド案も考えました。

ですが、ハイブリッドにするとShadow DOM（`::part()`など）とLight DOM（通常のCSS）が混ざります。そうなると、スタイルの当て方やSSR、フォームイベントの扱いがちぐはぐになってしまいます。なので、全部Light DOMのAngularネイティブ実装にしました（ADR-001）。

スタイルやセレクタのルールも決めています。

- セレクタは`@fluentui/web-components`の`fluent-*`と被らないように、`fui-`（要素）と`fui`（属性）にする
- ネイティブ要素の挙動をそのまま活かしたい`Button`は属性セレクタ（`<button fuiButton>`など）、複合構造の部品は要素セレクタ（`<fui-input>`など）にする
- カプセル化は`ViewEncapsulation.None`にし、クラス名をすべて`.fui-*`付きにする（`::ng-deep`を避け、投影した子要素へスタイルを当てやすくするため）

APIもReact v9のPropsやSlotsを直訳せず、`input()`・`model()`・`output()`・`<ng-content>`・DIといったAngularの書き方に置き換えました。

### フォームはSignal Formsを主軸にする

Angularのフォームコントロールには従来の`ControlValueAccessor`と、新しいSignal Formsがあります。Signal Forms側は`@angular/forms/signals`の`FormValueControl`や`FormCheckboxControl`を使います。仕様上、1つのクラスに両方は実装できません。

これから新しく作るライブラリなので、Signal Formsだけに絞りました（ADR-002）。`NG_VALUE_ACCESSOR`や`forwardRef`のお決まりのコードを書かずに、`model()`と`input()`だけで組めるので、かなりすっきりします。Zonelessの変更検知とも相性がいいです。

`<fui-field>`からは、DIで`FUI_FIELD_CONTEXT`を子コンポーネントへ渡しています。`<fui-input>`や`<fui-dropdown>`を中に置けば、`id`や`aria-describedby`、`aria-invalid`などは自動でつながります。

### `@fluentui/tokens`をそのままCSS変数として展開する

色やタイポグラフィ、ダークモードの定義を自前で持つと、本家の更新を追うのが大変です。なので、React v9と同じ`@fluentui/tokens`をそのまま使うことにしました（ADR-004）。`:root`にCSSカスタムプロパティ（`--colorNeutralBackground1`など）として展開しています。

アプリ全体は`provideFluentTheme()`と`FluentThemeService`で管理します。DOMへの反映は`DOCUMENT`トークンと`CSP_NONCE`を使って行うので、SSRでもクラッシュしません。

一部だけテーマや`dir`を変えたいときは`<fui-fluent-provider>`を使います。ただ、CDK Overlayは`<body>`直下に描画されるため、そのままではサブツリーのテーマが引き継がれないんですよね。そこは`fuiOverlayTheme`ディレクティブを付けると、`data-fui-theme-scope`と`dir`が同期されるようにしました。コードから呼びたいときは`bindFluentOverlayTheme()`も使えます。

### `@angular/cdk`と`@angular/aria`を土台にして、挙動はReact v9に合わせる

オーバーレイの配置や`Directionality`などは`@angular/cdk`に任せています。ただ、Fluent 2独自の挙動が標準とズレるところもあります。Buttonの`disabledFocusable`や、Dropdownのキーボード操作・`aria-activedescendant`の扱いなどです。そういうところは公開APIを変えずに、中身を自前で実装して合わせています（ADR-003）。

`FuiButton`はSSRのときの動きも細かく見ています。ハイドレーションが終わる前に`disabledFocusable`なボタンが押されても、イベントリプレイでクリックが通らないようにしました。

## 使い方

まずはパッケージとpeerDependenciesを入れます。

```shellscript
npm install @neko3cs/ngx-fluentui-angular @angular/cdk @angular/aria @fluentui/tokens
```

`app.config.ts`で初期テーマを渡します。

```typescript
import { ApplicationConfig, provideZonelessChangeDetection } from '@angular/core';
import { webLightTheme } from '@fluentui/tokens';
import { provideFluentTheme } from '@neko3cs/ngx-fluentui-angular/theme';

export const appConfig: ApplicationConfig = {
  providers: [provideZonelessChangeDetection(), provideFluentTheme(webLightTheme)],
};
```

あとは使いたいコンポーネントをセカンダリエントリーポイントからインポートするだけです。Signal Formsと組み合わせるとこんな感じです。

```typescript
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormField, email, form, required } from '@angular/forms/signals';
import { FuiButton } from '@neko3cs/ngx-fluentui-angular/button';
import { FuiCheckbox } from '@neko3cs/ngx-fluentui-angular/checkbox';
import { FuiDropdown, FuiOption } from '@neko3cs/ngx-fluentui-angular/dropdown';
import { FuiField } from '@neko3cs/ngx-fluentui-angular/field';
import { FuiInput } from '@neko3cs/ngx-fluentui-angular/input';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-signup',
  imports: [FormField, FuiButton, FuiCheckbox, FuiDropdown, FuiField, FuiInput, FuiOption],
  template: `
    <form (submit)="$event.preventDefault(); submit()">
      <fui-field
        label="メールアドレス"
        [required]="f.email().required()"
        [validationState]="showError(f.email()) ? 'error' : 'none'"
        [validationMessage]="showError(f.email()) ? f.email().errors()[0]?.message : undefined"
      >
        <fui-input [formField]="f.email" type="email" />
      </fui-field>

      <fui-field
        label="好きなペット"
        [required]="f.pet().required()"
        [validationState]="showError(f.pet()) ? 'error' : 'none'"
        [validationMessage]="showError(f.pet()) ? f.pet().errors()[0]?.message : undefined"
      >
        <fui-dropdown [formField]="f.pet" placeholder="ペットを選択">
          <fui-option value="cat">猫</fui-option>
          <fui-option value="dog">犬</fui-option>
        </fui-dropdown>
      </fui-field>

      <fui-field
        [required]="f.accepted().required()"
        [validationState]="showError(f.accepted()) ? 'error' : 'none'"
        [validationMessage]="
          showError(f.accepted()) ? f.accepted().errors()[0]?.message : undefined
        "
      >
        <fui-checkbox [formField]="f.accepted" label="利用規約に同意する" />
      </fui-field>

      <button fuiButton type="submit" appearance="primary">送信</button>
    </form>
  `,
})
export class Signup {
  protected readonly model = signal({ email: '', pet: '', accepted: false });
  protected readonly f = form(this.model, (path) => {
    required(path.email, { message: 'メールアドレスを入力してください。' });
    email(path.email, { message: 'メールアドレスの形式が正しくありません。' });
    required(path.pet, { message: '選択してください。' });
    required(path.accepted, { message: '同意が必要です。' });
  });

  protected showError(state: { touched(): boolean; invalid(): boolean }): boolean {
    return state.touched() && state.invalid();
  }

  protected submit(): void {
    if (this.f().valid()) {
      // this.model() を送信
    } else {
      this.f().markAsTouched();
    }
  }
}
```

## 今後の予定

v0.1.0はまだ土台ができたところなので、次のPhase 2（v0.2.0）に向けてIssueを積んでいます。

先に、導入やリリースの手間を減らすところから手を付ける予定です（[Issue #48](https://github.com/neko3cs/ngx-fluentui-angular/issues/48)）。

- GitHub Actionsとnpm Trusted Publishing（OIDC）による自動リリース
- `@fluentui/tokens`を`dependencies`にして`/theme`からre-exportし、入れるパッケージを減らす
- `ng add @neko3cs/ngx-fluentui-angular`スケマティックの追加

それが済んだらPhase 2（[Issue #30](https://github.com/neko3cs/ngx-fluentui-angular/issues/30)）に進みます。`@fluentui/react-components` v9の安定版48パッケージとの対応表を作ってから、業務画面でよく使う部品を増やしていくつもりです。

- フォーム系: Textarea、Switch、RadioGroup、Slider、SpinButton、Select、Combobox（Dropdownの複数選択も対応）
- 表示・サーフェス系: Label、Text、Divider、Link、Badge、Avatar、Persona、Card、Spinner、ProgressBar、Skeleton
- 通知・オーバーレイ・ナビゲーション系: MessageBar、Toast、Tooltip、Popover、Dialog、Drawer、Breadcrumb、Tabs、Menu

Table/DataGridやDatePicker、Treeといった大きめの部品は、その先のPhase 3で作ろうと思っています。

## さいごに

まだv0.1.0でコンポーネントは少ないですけど、Fluent 2のトークン展開やSignal Forms、Zoneless、SSR対応といった土台はひと通りできました。

興味があれば、ライブデモを触ってみてください。気になったところや「このコンポーネントがほしい」といった要望があれば、Issueを送っていただけると嬉しいです。
