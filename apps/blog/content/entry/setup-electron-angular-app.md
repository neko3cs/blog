---
Title: AngularアプリにElectronを導入する
Category:
- Angular
- Electron
- TypeScript
Date: 2026-03-17T15:47:41+09:00
URL: https://blog.neko3cs.net/entry/setup-electron-angular-app
---

## はじめに

Reactには`electron-vite`のようなテンプレートがありますが、Angularではあまり見かけません。

そこで今回は、`ng new`した直後のAngularプロジェクトにElectronを導入して、ローカルで起動できるようにするまでをまとめます。

構成としては、**Angularを先にビルドし、その成果物をElectronで開く方式** を使います。

## 完成イメージ

最終的な構成は以下です。

```text
.
├─ src/
├─ src-electron/
│  ├─ main.ts
│  ├─ preload.ts
│  └─ preload.d.ts
├─ electron-builder.yaml
├─ package.json
└─ tsconfig.electron.json
```

使うコマンドは主に以下です。

```shellscript
pnpm electron:dev
pnpm electron:build
```

## 前提条件

- Node.js 20以上
- pnpm
- Angular CLI

Angular CLIが未導入なら、先に以下を実行します。

```shellscript
pnpm add -g @angular/cli
```

## 手順

### 1. Angularプロジェクトを作成する

まずはベースになるAngularプロジェクトを作成します。

```shellscript
ng new electron-angular-app --package-manager pnpm
cd electron-angular-app
```

以降は`electron-angular-app`という名前を前提に書いています。別名の場合は読み替えてください。

### 2. Electron関連パッケージを追加する

Electron本体と、ビルドに必要な依存関係を追加します。

```shellscript
pnpm add -D electron electron-builder typescript @types/node @types/electron
```

### 3. Electron用ファイルを作成する

Electron側のコードを配置するためのディレクトリとファイルを用意します。

```shellscript
mkdir -p src-electron
touch src-electron/main.ts src-electron/preload.ts src-electron/preload.d.ts
```

### 4. `src-electron/main.ts`を作成する

Electronのメインプロセスを作成し、Angularのビルド成果物を開くようにします。

```typescript
import { app, BrowserWindow, ipcMain } from "electron";
import * as path from "path";

function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
    },
  });

  win.loadFile(path.join(__dirname, "../dist/electron-angular-app/browser/index.html"));
}

ipcMain.handle("ping", () => "pong");

app.whenReady().then(createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
```

`loadFile()`の`electron-angular-app`部分は、Angularのプロジェクト名に合わせて変更してください。

### 5. `src-electron/preload.ts`と`src-electron/preload.d.ts`を作成する

Renderer側へ公開するAPIと、その型定義を追加します。

`preload.ts`

```typescript
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("electronAPI", {
  ping: () => ipcRenderer.invoke("ping"),
});
```

`preload.d.ts`

```typescript
declare global {
  interface Window {
    electronAPI: {
      ping: () => Promise<string>;
    };
  }
}

export {};
```

### 6. `tsconfig.electron.json`を作成する

Electron側コードを別出力にするため、専用のTypeScript設定を追加します。

```json
{
  "compilerOptions": {
    "outDir": "./dist-electron",
    "module": "commonjs",
    "target": "es2020",
    "types": ["node", "electron"]
  },
  "include": ["src-electron/**/*.ts"]
}
```

### 7. `tsconfig.app.json`を更新する

`preload.d.ts`をAngular側で認識させるため、`include`に`src-electron/**/*.d.ts`を追加します。

```json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "outDir": "./out-tsc/app",
    "types": []
  },
  "include": ["src/**/*.ts", "src-electron/**/*.d.ts"],
  "exclude": ["src/**/*.spec.ts"]
}
```

### 8. `package.json`を更新する

Electron起動用と配布ビルド用のscriptsを追加します。

`main`とscriptsを追加します。

```json
{
  "main": "dist-electron/main.js",
  "scripts": {
    "start": "ng serve",
    "build": "ng build",
    "test": "ng test",
    "install:electron": "node ./node_modules/electron/install.js",
    "build:angular": "ng build --base-href ./",
    "build:electron": "tsc -p tsconfig.electron.json",
    "electron:dev": "pnpm build:angular && pnpm build:electron && electron .",
    "electron:build": "pnpm build:angular && pnpm build:electron && electron-builder"
  }
}
```

`build:angular`に`--base-href ./`を付けているのは、Electronがローカルファイルとして読み込みやすくするためです。

### 9. `electron-builder.yaml`を作成する

配布物を作成するためのElectron Builder設定を追加します。

```yaml
appId: com.example.angular-electron
productName: AngularElectronApp
directories:
  output: release
files:
  - dist/**/*
  - dist-electron/**/*
win:
  target: nsis
mac:
  target: dmg
linux:
  target: AppImage
```

### 10. Angular側から呼び出してみる

最後に、preload経由で公開したAPIをAngular側から呼び出してみます。

```typescript
const response = await window.electronAPI.ping();
console.log(response); // "pong"
```

## 動作確認

Angular単体で確認する場合:

```shellscript
pnpm start
```

Electronアプリとして起動する場合:

```shellscript
pnpm electron:dev
```

配布物を作成する場合:

```shellscript
pnpm electron:build
```

## おわりに

以上で、AngularプロジェクトにElectronを導入する最小構成が作れます。

まずはこの構成で動かし、その後必要に応じてdev server連携や自動リロードを追加していくのが進めやすいと思います。
