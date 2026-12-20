---
Title: gitconfigをinclude属性でファイル分けする
Category:
- git
Date: 2025-01-17T09:50:01+09:00
URL: https://blog.neko3cs.net/entry/how-to-use-gitconfig-include
---

## はじめに

.gitconfigを使うことで環境にgitの設定を記録できます。
ですが、たとえば、macOSとWindowsを使い分けているなど、環境ごとに設定を変えたい場合もあると思います。
そんな際に、`[include]`属性を用いて別ファイルに切り出すことで設定を分けることができます。

## 書き方

次のように書きます。

メインの.gitconfigには`[include]`属性を使って.gitconfig.localというファイルを見るように設定します。

```ini
[include]
    path = .gitconfig.local
```

.gitconfig.localには書く環境ごとの設定を書いておきます。
たとえば、Windows用のCredential ManagerのパスはWindows固有なので切り出しておきます。
これで共通部分と環境固有部分に分離できます。

`.gitconfig.local`

```ini
[credential]
    helper = 
    helper = C:/Program\\ Files/Git/mingw64/bin/git-credential-manager.exe
```

参考程度に私の.gitconfigのリンクを載せておきます。

https://github.com/neko3cs/.dotfiles/blob/main/config/.gitconfig
