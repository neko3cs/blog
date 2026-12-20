---
Title: git-credential-managerに使用するユーザーを記憶させる
Category:
- git
- GitHub
Date: 2025-03-17T13:13:13+09:00
URL: https://blog.neko3cs.net/entry/remember-username-git-credential-manager
---

以下のコマンドでリポジトリごとに使用するユーザーを設定できます。

```shellscript
git config --local credential.https://github.com.username <USER_NAME>
```

以下の記事では`--global`で使用していましたが、 `--local`でも動作しました。

https://github.com/git-ecosystem/git-credential-manager/blob/main/docs/multiple-users.md
