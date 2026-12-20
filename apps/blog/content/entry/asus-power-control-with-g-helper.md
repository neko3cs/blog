---
Title: ASUS製PCでPD 100W給電と200W充電器を使い分ける電力制御の手順
Category:
- Windows
Date: 2026-12-13T15:15:47+09:00
URL: https://blog.neko3cs.net/entry/asus-power-control-with-g-helper
---

## はじめに

ハイスペックなASUS製ノートPCを持ち運ぶとき、付属の200W充電器ってとにかく重くてかさばるんですよね。毎日バッグに入れて持ち歩くのは正直つらいので、外出先やサブの作業環境では手持ちのPD 100W（USB-C）充電器だけで済ませたいと考えました。

普段の作業はVisual StudioやVSCodeでのコーディング、ChatGPT・Claude・Antigravityなどを使った開発、Officeファイルの操作が中心です。外出先でローカルAI推論や複数エミュレーターの起動、動画編集といった重い処理をするわけではありません。それなら自宅デスクで200W充電器を挿したときだけ最大性能にして、PD 100W給電時は設定で消費電力を抑えればカバーできるのではと思い、制御手順を調べました。

この記事では、ASUS ProArt PX13（RTX 4070搭載モデル・HN7306WI）とG-Helper 0.291を使います。USB-C給電時はサイレント、純正200W接続時はターボへ切り替える設定手順をまとめます。

## なぜ純正のProArt Creator Hubだけだと足りないのか

ASUS ProArt PX13のUSB4（Type-C）ポートは充電入力が最大100Wで、純正の200W角型DCプラグとは別枠になっています。

純正ユーティリティのProArt Creator Hubにも、電源の状態に応じてパフォーマンスモードを自動で切り替える機能自体はあります。200W充電器を挿した状態で「パフォーマンス」、抜いた状態（バッテリー駆動）で「ウィスパー」にしておけば、抜き差しに合わせて自動で切り替わってくれるんですよね。

ただ、ProArt Creator Hubは「200W専用プラグ」も「PD 100W（USB-C）」も同じ「外部電源接続中（ACモード）」として扱います。そのため、200W接続時にパフォーマンスモードを設定していると、100WのUSB-C充電器を挿したときもパフォーマンスモードのまま維持されてしまいます。

USB-C給電時の消費電力を抑えるなら、100W充電器を挿すたびに`Fn + F`で手動切り替えする手もありますが、毎回やるのは面倒です。

## 設定手順

ASUS製ノートPC向けの軽量OSSツールである**G-Helper**を使います。パフォーマンスモードは設定ファイルで給電元ごとに記憶させます。GPUはG-Helperの「最適化」に任せます。

G-Helperの配布形式はポータブルな単体`.exe`ですが、ZIPを手動で落として配置するのは少し手間です。ここでは`winget`を使ってインストールから更新管理まで一括で済ませる手順にします。

### 1. wingetでG-Helperをインストールする

`Win + X`キーを押して「ターミナル」（またはPowerShell）を開き、次のコマンドを実行します。

```powershell
winget install seerge.g-helper
```

`winget`で入れておくと`AppData`配下に自動で配置され、スタートメニューにも登録されます。あとから更新したいときは`winget upgrade --all`、不要になったときは`winget uninstall seerge.g-helper`で綺麗に消せるのも楽なところです。

実行後に「正常にインストールされました」と出て、スタートメニューに「G-Helper」が追加されていれば完了です。

### 2. G-Helperの初期設定とASUS純正サービスの停止

スタートメニューからG-Helperを起動し、画面右下の「起動時に実行（Run on startup）」にチェックを入れます。タスクバー右下の通知領域に「G」アイコンが常駐すればOKです。

G-Helperで切り替えた設定をProArt Creator Hub側で上書きされないように、ASUS純正サービスを止めます。G-Helperでまとめて止めると、MyASUSの「システムアップデート」に使うサービスまで止まります。ここはWindowsの「サービス」で一つずつ設定します。

1. `Win + R`から`services.msc`を開きます。各サービスのプロパティにある「サービス名」で対象を確認します。
2. 表で「自動」とした2つは、「スタートアップの種類」を「自動」にします。停止している場合は「開始」をクリックします。
3. 表で「無効」とした5つは、PCにあるものを個別に停止し、「スタートアップの種類」を「無効」にします。すでに停止しているサービスも「無効」にします。

| サービス名 | 設定後のスタートアップの種類 |
| --- | --- |
| `AsusAppService` | 自動（MyASUS用） |
| `ASUSSoftwareManager` | 自動（MyASUS用） |
| `ASUSOptimization` | 無効 |
| `ASUSSwitch` | 無効 |
| `ASUSSystemAnalysis` | 無効 |
| `ASUSSystemDiagnosis` | 無効 |
| `ArmouryCrateProArtService` | 無効 |

### 3. config.jsonでUSB-Cと200W専用ACの区別を有効にする

G-HelperでUSB-C給電と純正200W接続の**パフォーマンスモード**を別々に記憶するには、設定ファイルにオプションを追加します。

1. システムトレイの「G」アイコンを右クリックし、G-Helperをいったん終了します。
2. `%AppData%\GHelper\config.json`をテキストエディタで開き、`"usbc_profile": 1`と`"services_skip": 1`を追加します。既存のキーがあれば値を更新し、JSONのカンマの位置を確認してから保存します。
3. G-Helperをもう一度起動します。

`usbc_profile`を有効にすると、バッテリー駆動、USB-C給電、純正200W接続のそれぞれで、最後に選んだパフォーマンスモードが記憶されます。[G-Helperの設定リファレンス](https://g-helper.com/power-user-settings/)

`services_skip`は、G-Helper起動時のASUSサービスの一括停止をスキップする設定です。どのサービスを自動起動するかはWindows側で設定します。[G-Helper 0.291のサービス起動時処理](https://github.com/seerge/g-helper/blob/v0.291/app/Helpers/AsusService.cs)

### 4. 充電器ごとのプロファイルを記憶させる

GPUモードは両方の充電器で「最適化（Optimized）」のままにします。G-Helperの「その他の設定」を開き、次の項目をオンにします。
> 最適化モードでUSB-C充電器でGPUを無効にする
この設定でUSB-C給電時はエコ相当、純正200W接続時は標準相当になります。[G-Helper 0.291のGPU切り替え処理](https://github.com/seerge/g-helper/blob/v0.291/app/Gpu/GPUModeControl.cs)

#### USB-C（PD 100W充電器）接続時の設定

USB-C（100W充電器）だけを挿し、G-Helperでパフォーマンスモードを「サイレント（Silent）」にします。画面のリフレッシュレートは、60Hzの選択肢がある場合だけ選びます。

タスクマネージャーの「パフォーマンス」タブで「NVIDIA GeForce RTX 4070」が表示されなくなったことを確認します。

#### 純正200W充電器接続時の設定

USB-Cケーブルを抜き、純正200W充電器（角型プラグ）を挿して、パフォーマンスモードを「ターボ（Turbo）」にします。タスクマネージャーにRTX 4070が戻ったことを確認します。

### Windows 11側・NVIDIA側の設定について

G-Helperとあわせて、OS側やGPUドライバ側の設定も整理しておきます。

#### Windows 11の電源設定は標準に戻しておく

Windows 11の標準機能だけでも消費電力を抑えることはできます。たとえば「設定」＞「システム」＞「電源とバッテリー」の「電源モード」を「最適な電力効率」にする方法があります。また、`Win + R`から`powercfg.cpl`を開き、「プロセッサの電源管理」＞「最大のプロセッサの状態」を`80%`前後に下げることもできます。

ただ、Windows 11側も「200W充電器」と「USB-C 100W充電器」を区別できず、どちらも同じ「電源に接続」として扱います。Windows側でCPUの上限を絞ってしまうと、自宅で200W充電器を挿したときも性能が出ず、手動で戻す手間が発生してしまいます。

すでにWindows側の設定をいじっていた場合は、次のように標準状態へ戻し、電力制御はG-Helperに一本化しておくのがシンプルです。

- **電源モード（電源に接続）:** `バランス`
- **最大のプロセッサの状態（電源に接続）:** `100%`

#### NVIDIAコントロールパネルの電源管理モード

GPUが有効な状態（`Standard`など）で、ブラウザやエディタのハードウェアアクセラレーション程度なのにRTX 4070が高クロックに張り付くのを防ぐため、NVIDIA側の設定も確認しておきます。

1. デスクトップの右クリックメニュー（またはWindows検索）から「NVIDIAコントロールパネル」を開きます。
2. 左メニューの「3D設定の管理」＞「グローバル設定」タブを開きます。
3. 「電源管理モード」を「パフォーマンス最大化を優先」ではなく「標準（Normal）」にして「適用」をクリックします。

### 設定後の動作確認

1. USB-Cに挿し替え、サイレントに戻り、タスクマネージャーのGPU一覧からRTX 4070が消えることを確認します。
2. 純正200Wに挿し替え、ターボに戻り、RTX 4070がGPU一覧に表示されることを確認します。
3. 純正200Wに接続した状態でWindowsを再起動します。G-Helperが自動起動し、ターボで動作することと、RTX 4070がGPU一覧に表示されることを確認します。
4. MyASUSを開き、「システムアップデート」の結果が表示されることを確認します。

## それでもバッテリーが減るときの切り分け

G-HelperやWindowsの充放電ワット数は、バッテリー側の値です。USB-C給電中に残量を維持できているかは、普段の作業中の残量の推移を見て判断します。

1. 普段の作業を始める前と、しばらく作業したあとで残量を確認します。PowerShellで`powercfg /batteryreport`を実行すると、出力されたHTMLの「Recent usage」で、記録時点ごとの残量（mWh）を確認できます。
2. 設定直後と残量が減っているときに、タスクマネージャーの「パフォーマンス」タブで現在のGPU一覧を確認します。PowerShellなら`Get-PnpDevice -Class Display -PresentOnly`で、現在接続されているディスプレイアダプターを確認できます。
3. 充電器やケーブル、パフォーマンスモードを比べるときは、開始時の残量や作業負荷をそろえ、条件を一つずつ変えます。
4. USB-C給電中にRTX 4070が再認識されていたら、G-HelperのGPUモードをいったん「標準」にしてから「最適化」に戻し、GPU一覧を再確認します。

[Microsoft Learnの`powercfg /batteryreport`](https://learn.microsoft.com/ja-jp/windows-hardware/design/device-experiences/powercfg-command-line-options#batteryreport)と[`Get-PnpDevice`](https://learn.microsoft.com/ja-jp/powershell/module/pnpdevice/get-pnpdevice)も参照してください。

## 実機で確認した結果

### 充電器の挿し替えとWindowsの再起動

PX13で、USB-Cから純正200Wへ、純正200WからUSB-Cへと挿し替えてみました。どちらに挿し替えても、パフォーマンスモードとGPUは自動で切り替わりました。内蔵画面は60Hzで、リフレッシュレートの切り替えは不要でした。

純正200Wを接続したまま再起動して、G-Helperの自動起動、ターボでの動作、RTX 4070の復帰を確認しました。USB-Cを挿したままのWindows再起動は未検証です。

### ASUSサービスとMyASUSのシステムアップデート

Windowsのサービス変更履歴に記録されたのは、設定手順の表にある7件です。最初の一括停止でMyASUS用の2つを含む6件が無効になり、`ArmouryCrateProArtService`の無効化はそのあとに記録されました。

MyASUS用の2つを自動起動に戻し、`"services_skip": 1`を追加した状態でWindowsを再起動しました。MyASUSの「システムアップデート」には「最新」と表示されました。

### USB-C給電中のRTX 4070の再認識

G-HelperのGPUモードが「最適化」のままでも、USB-C給電中にWindowsがRTX 4070を再認識したことがありました。`Get-PnpDevice -Class Display -PresentOnly`で確認しています。近い時刻にASUSサービスが再有効化された記録もありましたが、GPUの再認識との関係は分かっていません。

このときは、G-HelperのGPUモードをいったん「標準」にしてから「最適化」に戻すと、WindowsのGPU一覧からRTX 4070が消えました。

### PX13で約15分ずつ試した結果

PowerShellで`RemainingCapacity`（mWh）を時系列で記録しました。放電の表示は0 Wでしたが、残量の記録を追うと減っていました。USB-Cからの実受電電力は測っていないため、100Wで給電されていたか、何が残量低下の原因だったかは分かりません。

充電器はUGREEN Nexode Air 100W（X880、定格20 V・5 A）です。3回とも同じ充電器とPC側のUSB-Cポートを使い、測定中にRTX 4070が検出されていないことを確認しました。[X880の出力仕様](https://www.chargerlab.com/teardown-of-the-ugreen-nexode-air-100w-usb-c-gan-fast-charger-set/)

| USB-C 100Wの構成 | 約15分のバッテリー残量の変化 |
| --- | ---: |
| UGREEN 70645（L字・2 m）＋サイレント | 13.1 Wh減 |
| 充電器の付属ケーブル＋サイレント | 7.1 Wh増 |
| 充電器の付属ケーブル＋バランス | 9.5 Wh減 |

サイレントで付属ケーブルを使った回では、約15分の測定を通して残量は増えました。後半の一部では残量が下がりました。開始時の残量や作業負荷はそろえていないので、残量の差がケーブルによるものかは判断できません。

## おわりに

重い200W充電器を毎日持ち歩かなくて済むように、ASUS製PCでPD 100W給電と200W充電器を自動で使い分ける手順をまとめました。

- 純正のProArt Creator Hubは200WとUSB-C 100Wをどちらも同じ「AC接続」扱いにしてしまうため、100W給電時の自動省電力化には向かない
- `usbc_profile`でUSB-Cはサイレント、純正200Wはターボを記憶させ、GPUは「最適化」とUSB-Cでの無効化オプションで切り替える
- Creator Hubによる設定の上書きを防ぐため、ASUS純正サービスはMyASUSの更新に必要な2つを残して停止する
- PX13では両方向の自動切り替えを確認できた。USB-C給電で残量を維持できるかは、普段の作業中に残量の推移を見て判断する
- Windows 11側の電源設定は標準（バランス・最大プロセッサ状態100%）に戻し、制御をG-Helperへ任せるのが管理しやすい

自宅では200Wプラグを挿してフル性能、外では手持ちの100W充電器で身軽に運用したい方の参考になれば幸いです。

## AIエージェントに設定を任せる場合

次のプロンプトでは、PowerShellでできる部分と画面操作が必要な部分を順に進めます。GUI操作に対応しない環境では、該当する手順を手動で進めてください。充電器の挿し替えと管理者権限（UAC）の承認は、利用者が行います。

<details>
<summary>AIエージェント用プロンプト</summary>


````markdown
このASUS製Windows 11 PCで、PD 100W（USB-C）給電時はサイレント、純正200W充電器接続時はターボへ自動で切り替わるように設定してください。GPUモードは「最適化」にして、USB-C給電時にdGPUを無効化する設定を使ってください。

コマンドで実行できる箇所はPowerShellを使ってください。GUI操作に対応しない環境では、該当する手順を具体的に案内し、私が手動で操作した結果を確認してから続けてください。充電器の挿し替えとUACの承認は私が行います。必要になった時点で依頼し、操作が済むまで待ってください。

## 実行してほしい手順

### 1. G-Helperのインストール（PowerShell）
未インストールであれば、以下を実行してG-Helperを導入してください。

```powershell
winget install seerge.g-helper
```

### 2. G-Helperの初期設定（GUI）とASUS純正サービスの個別停止（PowerShell）
スタートメニューからG-Helperを起動して、画面右下の「起動時に実行（Run on startup）」にチェックを入れてください。

ProArt Creator Hubによる設定の上書きを防ぐため、検証したPX13の構成に合わせて、管理者権限のPowerShellで以下を実行してください。MyASUS用の2件は自動起動にし、残りの5件は停止して起動設定を「無効」にします。UACの承認が必要なら私に引き継いでください。エラーが出たら、どのサービスで何が起きたかと、実行後の各サービスの状態を報告してください。

```powershell
$myAsusServices = @('AsusAppService', 'ASUSSoftwareManager')
$servicesToDisable = @(
    'ASUSOptimization'
    'ASUSSwitch'
    'ASUSSystemAnalysis'
    'ASUSSystemDiagnosis'
    'ArmouryCrateProArtService'
)

foreach ($service in (Get-Service -Name $myAsusServices -ErrorAction Stop)) {
    Set-Service -Name $service.Name -StartupType Automatic -ErrorAction Stop
    if ($service.Status -eq 'Stopped') {
        Start-Service -Name $service.Name -ErrorAction Stop
    }
}

foreach ($name in $servicesToDisable) {
    $service = Get-Service -Name $name -ErrorAction SilentlyContinue
    if (-not $service) {
        Write-Warning "サービスが見つかりません: $name"
        continue
    }

    if ($service.Status -ne 'Stopped') {
        Stop-Service -Name $name -ErrorAction Stop
    }
    Set-Service -Name $name -StartupType Disabled -ErrorAction Stop
}

Get-Service -Name ($myAsusServices + $servicesToDisable) -ErrorAction SilentlyContinue |
    Select-Object Name, Status, StartType
```

### 3. config.jsonでUSB-Cと200W専用ACの区別を有効化（PowerShell）
通知領域の「G」アイコンからG-Helperを終了し、`%AppData%\GHelper\config.json`の既存設定を保ったまま`"usbc_profile": 1`と`"services_skip": 1`を追加または更新してください。`services_skip`は、MyASUS用に残した2つのサービスがG-Helperの起動時に一括停止されるのを防ぎます。JSONとして読み取れることを確認してからG-Helperを起動してください。

### 4. Windows 11の電源設定を標準に戻す（PowerShell）
Windows側で電源設定を変更していた場合は、電源接続時の「電源モード」を「バランス」に戻してください。電源プランと最大のプロセッサの状態も変更していた場合は、以下のコマンドで標準に戻してください。

```powershell
powercfg /setactive SCHEME_BALANCED
powercfg /setacvalueindex SCHEME_CURRENT SUB_PROCESSOR PROCTHROTTLEMAX 100
powercfg /setactive SCHEME_CURRENT
```

### 5. NVIDIAコントロールパネルの設定（GUI）
NVIDIA GPUが搭載されている場合は、「NVIDIAコントロールパネル」を開き、「3D設定の管理」＞「グローバル設定」の「電源管理モード」を「標準（Normal）」にして「適用」してください。

### 6. 充電器ごとのプロファイル登録（私と連携してGUI操作）
1. GPUモードを「最適化」にし、「その他の設定」→「最適化モードでUSB-C充電器でGPUを無効にする」をオンにしてください。両方の給電元でGPUモードは「最適化」を維持してください。
2. 私にUSB-C（PD 100W）充電器だけを挿すよう依頼してください。接続後、パフォーマンスモードを「サイレント」にします。60Hzの選択肢がある場合だけ選び、RTX 4070がWindowsの現在のGPU一覧から消えたことを確認してください。
3. 私にUSB-Cを抜いて純正200W充電器を挿すよう依頼してください。接続後、パフォーマンスモードを「ターボ」にし、RTX 4070がGPU一覧に戻ったことを確認してください。
4. 私が再起動したあとに、MyASUSの「システムアップデート」の表示と、純正200W接続時のG-Helper自動起動、ターボ、RTX 4070の復帰を確認してください。USB-Cに挿し替えたあとも、Creator Hub側でパフォーマンスモードが上書きされないことを確認してください。

### 7. 切り替えの再確認と完了報告
もう一度USB-C給電に切り替え、サイレントとGPUの状態を確認してください。バッテリー残量が減る場合は、`powercfg /batteryreport`の「Recent usage」で残量（mWh）の推移を調べ、`Get-PnpDevice -Class Display -PresentOnly`でその時点のGPU一覧を確認してください。RTX 4070が再認識されていたら、G-Helperで「標準」から「最適化」に選び直し、GPU一覧を再確認してください。充放電表示のWはバッテリー側の値として扱ってください。挿し替えと再起動で確認できた結果を給電元ごとに報告し、未確認の条件も記録してください。
````


</details>
