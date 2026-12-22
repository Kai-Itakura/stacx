# CLAUDE.md - StacX

守るルール・どこを見るか、だけを書く。説明と判断の記録は `docs/` に置く。

**StacX**: 業務中に起きた問題とその解決を STAR として蓄積し、職務経歴書として出力する個人向けアプリ。用語（User / Identity / Project / STAR / Tag / 技術スタック）の正典は `CONTEXT.md`。

pnpm workspace。`packages/web`（React Router v8 + shadcn/ui + Conform）と `packages/api`（Hono on Workers + Drizzle + D1）。web は `/api/*` を Service Binding で api に中継する同一オリジン構成。認証は Google OIDC のみ（Phase 1）。

Phase 1（MVP）。画面 1〜3（インテーク `/`、プロジェクト `/projects`、STAR `/memos`）とタグ管理 `/tags` は実装済み、画面 4（レジュメ `/resume`）は未着手。マルチテナントを意識しつつ過剰実装はしない。

## 作業ガイドライン

1. 不明な点は質問する。推測でコードを書かない
2. 設計判断が必要な変更は事前にユーザーに確認する
3. 既存のコーディング規約・ディレクトリ構成を尊重する
4. 大きな変更は小さなコミット単位に分割する
5. 新しいライブラリは提案にとどめ、勝手に追加しない
6. TDD で進める（Red → Green → Refactor）。ドメインロジック・分岐・境界にテストを集中させ、型で保証される部分や単純な通過コードは追わない。詳細は `docs/07-testing.md`
7. コメントはコードから読み取れないことの説明に限る。JSDoc のような機能の説明か、コードを見ても分からない理由・制約の説明にとどめる。過去の経緯やバグ修正の背景など、コードから読み取れる内容の言い換えは書かない
8. ドキュメントと既存のコードが食い違うときはコードの書き方に従い、見つけた食い違いを最後の返答ですべて挙げること

## 作業前に読むもの

| これをするとき | 読む |
|---|---|
| コミット・PR を出す | `docs/06-development.md`「ブランチ戦略」「コミットメッセージ規約」— `feat/*` → `stg` → `main`。**`main` への PR は `stg` からのみ** |
| action を書く | `docs/adr/0008-handle-action-scope.md` — `handleAction` は同一 action 内の intent 分岐にのみ使う |
| web から API を呼ぶ | `docs/06-development.md`「ローカル開発の同一オリジン化」— 相対パス `/api/...` のみ |
| ディレクトリやパッケージを増やす | `docs/03-architecture.md` — api はドメイン単位、`packages/shared` は作らない |
| web のテストを書く | `docs/07-testing.md`「packages/web のコンポーネントテスト」— `createRoutesStub` に resource route も登録、`encType` 明示、など落とし穴がある |
| api のテストを書く | `docs/07-testing.md`「実行環境の理解」— すべて workerd 内で動き、Node API は使えない |
| スキーマを変える | `docs/db-schema.md` → `docs/06-development.md`「D1 マイグレーション」— D1 は不可逆、必ず `stg` で先に流す |
| CI / デプロイを触る | `docs/06-development.md`「自動デプロイ」— `deploy.yml` は `workflow_run` なので `main` にマージされるまで新しいファイルで動かない |
| 手動デプロイ・環境構築 | `docs/08-deploy.md` — web の環境はビルド時に `CLOUDFLARE_ENV` で決まる |
| 認証を触る | `docs/05-auth.md`、ADR 0002 / 0003 / 0004 |
| なぜこの設計か | `docs/adr/` |
| 画面の見た目を確認する | `.claude/skills/design-review` |
| api の project / tag / memo / star / スキーマを変える | `.claude/skills/verify-tenant-isolation` — テナント分離を `pnpm verify:tenant-isolation` で検査する |

その他: `01-product-vision`（スコープ）、`02-tech-stack`（選定理由）、`04-screens`（画面仕様）。
