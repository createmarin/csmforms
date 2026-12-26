# CSM-Forms｜クリエイティブスタジオ眞凛 公式フォーム

クリエイティブスタジオ眞凛（CREATIVE STUDIO MARIN）の公式フォーム専用サイト（公開URL: `https://form.csmarin.com/`）です。

- **スタック**: React + Vite + TypeScript + Tailwind CSS v4 + Express (`server.ts`)
- **認証 / DB**: Firebase Authentication（Google / CSM-ID）+ Firestore（CSM-Hub 共通）
  - `projectId`: `yttriferous-contact-lds98`
  - `firestoreDatabaseId`: `ai-studio-9918daf8-9ec1-48d9-a468-5a0bcbdd6ed2`
  - **`firestore.rules` は CSM-Hub 側で一元管理しているため、このリポジトリからは上書き・再デプロイしません。**

---

## ローカル開発・環境変数

```bash
npm install --legacy-peer-deps
npm run dev
```

開発サーバーはポート `3000` で起動します。

| 変数名 | 用途 |
| --- | --- |
| `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile の公開サイトキー（未設定時は自動でスキップ） |
| `TURNSTILE_SECRET_KEY` | サーバー側検証（`POST /api/verify-turnstile`）用シークレットキー |

---

## CoreServer + GitHub Actions FTPS 本番デプロイ手順

リポジトリ内には `.github/workflows/*.yml` を含めていません。GitHub.com の **Actions → New workflow** から設定してください。

### 1. GitHub Secrets の登録
リポジトリの **Settings → Secrets and variables → Actions** に以下を登録します。

- `FTP_SERVER`（CoreServer の FTPS ホスト名）
- `FTP_USERNAME`（FTP ユーザー名）
- `FTP_PASSWORD`（FTP パスワード）
- `FTP_SERVER_DIR`（アップロード先ディレクトリ、例: `/public_html/form.csmarin.com/`）
- `VITE_TURNSTILE_SITE_KEY`（Turnstile を有効にする場合のみ）

### 2. ワークフロー例（GitHub.com 上で作成）

```yaml
name: Deploy CSM-Forms to CoreServer

on:
  push:
    branches: [main]
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm install --legacy-peer-deps
      - run: npm run build
        env:
          VITE_TURNSTILE_SITE_KEY: ${{ secrets.VITE_TURNSTILE_SITE_KEY }}
      - name: Copy CoreServer config and PHP API
        run: |
          cp coreserver/.htaccess dist/.htaccess
          mkdir -p dist/api
          cp coreserver/api/verify-turnstile.php dist/api/verify-turnstile.php
      - uses: SamKirkland/FTP-Deploy-Action@v4.3.5
        with:
          server: ${{ secrets.FTP_SERVER }}
          username: ${{ secrets.FTP_USERNAME }}
          password: ${{ secrets.FTP_PASSWORD }}
          local-dir: ./dist/
          server-dir: ${{ secrets.FTP_SERVER_DIR }}
          protocol: ftps
          exclude: |
            **/.git*
            **/api/turnstile-secret.local.php
```

### 3. CoreServer 上での Turnstile シークレット配置
1. `coreserver/api/turnstile-secret.local.php.example` をコピーして `turnstile-secret.local.php` を作成し、Cloudflare Turnstile のシークレットキーを記入します。
2. CoreServer の `api/turnstile-secret.local.php` に手動アップロードします（Git にはコミットされません）。
3. `coreserver/.htaccess` により `.local.php` への直接 HTTP アクセスは拒否されます。

### 4. Firebase / Cloudflare 確認事項
- Firebase Console の **Authentication → Settings → Authorized domains** に `form.csmarin.com` が追加されていることを確認してください。
- Cloudflare DNS で `form.csmarin.com` を CoreServer へ向け、SSL/TLS モードを「フル（厳密）」にして運用することを推奨します。
