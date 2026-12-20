---
Title: WSL2にDocker環境を構築する - ダイジェスト版
Category:
- Docker
- Windows
- WSL
Date: 2026-02-26T15:02:16+09:00
URL: https://blog.neko3cs.net/entry/setup-docker-in-wsl2
---

備忘録として必要最低限の情報だけまとめます。

## 実行するコマンド

```shellscript
sudo apt update && sudo apt upgrade -y
sudo apt install curl apt-transport-https -y
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg
echo "deb [arch=amd64 signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update && sudo apt install docker-ce docker-ce-cli containerd.io docker-compose -y
sudo service docker start
sudo gpasswd -a $USER docker
```

## 参考サイト

- [windowsにWSL2+Docker環境を構築する手順 #Windows - Qiita](https://qiita.com/taka777n/items/ea3a1b3a2802aabf3db2)
- [【docker】エラー対処方法”Got permission denied while trying to connect to the Docker daemon socket at unix” | with AI Life](https://with-ai-lab.com/2021/12/21/372/)
  - `docker ps`してエラーしたらこのサイトを見ます
