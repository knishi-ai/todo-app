# Aster Hub Closing App

決算処理システムを含む静的Webアプリです。ユーザー認証、パスワード再設定、決算処理、仕訳プレビュー、不具合修正状況の表示を確認できます。

## 機能

- ログイン、ログアウト
- 新規ユーザー登録
- パスワード再設定リンク送信
- 決算処理の実行
- 決算サマリー表示
- 仕訳プレビュー表示
- 不具合修正状況の表示

## デモアカウント

```text
メールアドレス: admin@example.com
パスワード: password123
```

## 起動方法

Pythonの簡易HTTPサーバーで起動できます。

```powershell
python -m http.server 4173 --bind 127.0.0.1
```

ブラウザで次のURLを開きます。

```text
http://127.0.0.1:4173/index.html
```

## ファイル構成

```text
index.html    画面構成
styles.css    スタイル
app.js        認証、決算処理、画面制御
```

## テスト

JavaScriptの構文チェック:

```powershell
node --check app.js
```

Pythonテスト:

```powershell
pytest
```

## 注意

このアプリはデモ用です。ユーザー情報とセッションはブラウザの `localStorage` / `sessionStorage` に保存されます。
