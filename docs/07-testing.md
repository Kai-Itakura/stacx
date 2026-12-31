# 07. テスト方針

## 基本方針: TDD

新機能・バグ修正は **Red → Green → Refactor** で進める。

1. **Red**: まず失敗するテストを書く（期待する振る舞いを先に定義する）
2. **Green**: テストを通す最小限の実装を書く
3. **Refactor**: テストが緑のまま内部を整理する

「型で保証される」「単純な通過コード」までは追わず、ドメインロジック・分岐・境界にテストを集中させる。

---

## スタック

| ライブラリ | 役割 |
|---|---|
| **Vitest**（3.2.x 系） | テストランナー |
| **@cloudflare/vitest-pool-workers**（0.8.x 系） | テストを実 workerd ランタイム内で実行し、本物の D1 等のバインディングを与える |

### バージョン選定の注意
pool-workers の最新 `0.16` 系（Vitest 4 対応）は、ドキュメント化された `defineWorkersConfig` / `/config` サブパスを**廃止**している。公式ドキュメント・例がそのまま使える**安定版（0.8 系 + Vitest 3.2 系）**を採用する。Vitest 4 系の安定とドキュメント整備が進んだら追従を検討する。

---

## 実行環境

**すべてのテストファイルは（単体テストも含め）workerd の中で実行される。** これは pool-workers が Vitest の Node ベース実行環境を workerd ベースに丸ごと差し替えるため。

- 本番と同じランタイムで検証できる（`crypto.getRandomValues` や D1 バインディングが本番同様に使える／`fs` など使えない）= **ローカルと本番のズレを排除**
- 実行は **Miniflare + workerd でローカル完結**（オフライン可）。D1 はローカル SQLite にマイグレーションを適用したもの

### どのファイルがどこで動くか（tsconfig の分け方の根拠）

| 対象 | 実行環境 | tsconfig |
|---|---|---|
| `vitest.config.ts`（設定スクリプト） | **Node**（Vitest を起動する側） | `tsconfig.node.json`（node 型あり） |
| `src/**`（worker 本体） | **workerd** | `tsconfig.json`（node/DOM 型なし） |
| `test/**/*.test.ts` | **workerd** | `tsconfig.json`（同上） |

→ worker 本体とテストでは Node API を型レベルで使えない（誤用を弾く）。設定ファイルだけ Node API を許可する。

---

## ディレクトリ構成（配置ルール）

単体テスト（UT）は対象ソースの隣に置く（コロケーション）。複数モジュール横断・worker 全体（E2E）と、テスト用インフラだけ `test/` に集約する。下は auth まわりの抜粋で、他のドメイン（project / star / tag）も同じ置き方をしている。

```
packages/api/
├── vitest.config.ts            # pool-workers 設定（wrangler.toml 参照, D1 へ migrations 適用, カバレッジ）
├── tsconfig.node.json          # 設定ファイル用（node 型）
├── src/
│   └── auth/
│       ├── cookie.ts
│       ├── cookie.test.ts          # ← UT は隣に置く
│       ├── session.ts
│       ├── session.test.ts         # ← generateSessionId の UT
│       ├── account.ts
│       └── providers/
│           ├── google.ts
│           ├── google.test.ts
│           ├── registry.ts
│           └── registry.test.ts
└── test/
    ├── apply-migrations.ts     # setup: テスト用 D1 に migrations を適用
    ├── env.d.ts                # cloudflare:test の ProvidedEnv 型
    └── integration/            # D1 / worker(SELF) を使う横断テスト
        ├── account.test.ts     #   loginWithIdentity（D1）
        ├── session.test.ts     #   findAuthUser（D1）
        └── routes.test.ts      #   worker 全体（SELF.fetch）
```

判断基準:

- **UT（コロケーション）**: 入出力が1モジュールで完結する純ロジック（Cookie 名の切替、`isProviderId`、認可 URL 生成、ID 生成 等）。「どのテストがどのファイルか」が場所で分かる
- **integration（`test/`）**: 本物の D1 を使う（`loginWithIdentity` / `findAuthUser`）、または worker 全体を `SELF.fetch` で叩く（ルート/ミドルウェア）など、**特定1ファイルに紐づかない**もの
- どちらも実行は workerd 内（配置が違うだけで実行環境は同じ）

---

## D1 を使うテスト

- `vitest.config.ts` で `readD1Migrations` がマイグレーションを読み、`test/apply-migrations.ts`（setup）の `applyD1Migrations` でテスト用 D1 に適用する（冪等）
- 各テストの独立性は `beforeEach` で関連テーブルを `DELETE` して確保する
- `drizzle(env.DB, { schema })` で本物の D1 に対してクエリ・`db.batch` を実行し、SQL の実挙動を検証する

---

## 外部 IdP（Google）の扱い

- ネットワークに出る `Provider.verify()`（トークン交換）は**そのまま叩かない**。`createAuthorizationURL` など**通信しない部分**を検証する
- callback の完全な往復（E2E）が必要なときは、`arctic` の `validateAuthorizationCode` / `decodeIdToken` を `vi.mock` でスタブする
- テスト用のダミー認証情報（`GOOGLE_CLIENT_ID` 等）は `vitest.config.ts` の **miniflare bindings で注入**する。`.dev.vars`（gitignore 済み）には依存しない＝**CI でも再現可能**

---

## カバレッジと閾値

書き忘れ防止のため、カバレッジに**下限（しきい値）**を設け、下回ったら失敗させる。

- プロバイダは **istanbul**（workerd 内では v8 provider が動かないため）。`@vitest/coverage-istanbul` を使用
- 対象は `src/**/*.ts`（`*.test.ts` と `src/db/migrations/**` は除外）
- しきい値は **現状値の少し下を床にしたラチェット**。新規コードがテストを伴わず入ると下回って落ちる。テストを増やしたら床も引き上げていく
- IdP への通信を伴う `Provider.verify()` / callback 成功分岐は意図的に未カバーのため、`branches` は低めに設定している

```sh
pnpm --filter @stacx/api test:coverage   # カバレッジ計測 + しきい値チェック
```

## CI（GitHub Actions）

`.github/workflows/ci.yml` が **`main` / `stg` への PR と push** で起動し、以下を実行する。ローカルで流し忘れても CI が拾う。

1. `biome ci .`（lint + format 検証、書き込みなし）
2. `pnpm -r typecheck`（worker + 設定ファイル）
3. `pnpm --filter @stacx/api test:coverage`（api のテスト + カバレッジしきい値）
4. `pnpm --filter @stacx/api verify:tenant-isolation`（テナント分離の網羅検証。`.claude/skills/verify-tenant-isolation`）
5. `pnpm --filter @stacx/web test`（web のテスト。しきい値は設けていない）

`main` は ruleset で `ci` を必須チェックにしているため、失敗すると `main` へマージできない。`stg` には必須チェックが無い。

## コマンド

```sh
pnpm --filter @stacx/api test          # 一回実行
pnpm --filter @stacx/api test:watch    # 監視実行（TDD 中はこれ）
pnpm --filter @stacx/api test:coverage # カバレッジ + しきい値
pnpm --filter @stacx/api typecheck     # worker と設定ファイルの両方を tsc
pnpm check                             # Biome（lint + format + import 整列）
```

---

## packages/web のコンポーネントテスト

web（React Router framework mode）の UI テストは api とは別構成。**Vitest + @testing-library/react + jsdom ベースのカスタム環境 + React Router の `createRoutesStub`** で、loader/action を差し替えながらコンポーネントの振る舞い（Conform のバリデーション、fetcher 送信、フォーカス制御など）を検証する。

```
packages/web/
├── vitest.config.ts                     # app の vite.config.ts とは別。plugins:[react()], ~/ alias
├── test/
│   ├── environment-jsdom-undici.ts      # カスタム vitest 環境（下記「経緯」参照）
│   ├── setup.ts                         # jest-dom matcher, matchMedia モック, cleanup
│   └── cloudflare-workers-stub.ts       # `cloudflare:workers` の alias 先（export const env = {}）
└── app/routes/home.test.tsx             # テストはソースにコロケーション
```

```sh
pnpm --filter @stacx/web test        # 一回実行
pnpm --filter @stacx/web test:watch  # 監視実行
```

### なぜカスタム環境が要るのか

`createRoutesStub`（RR のデータルーター）は **Node ネイティブ（undici）の fetch 系 API**（`Request` / `AbortSignal` / `URLSearchParams` など）を前提に動く。ところが DOM エミュレータはこれらをグローバルに自前実装で上書きするため、既製の環境はどちらも RR + Conform と両立しない：

- **素の jsdom**: fetch 系を jsdom 実装で上書き → undici の Request と混ざり、`Expected signal to be an instance of AbortSignal` や `Content-Type was not one of ...` で落ちる
- **happy-dom**: fetch 系は自己完結だが、form submit の `event.target` が form 要素にならない。Conform は不変条件 `event.target === document.forms.namedItem(formId)` を検査するため全フォームテストが落ちる

解決が `test/environment-jsdom-undici.ts`：jsdom をセットアップした**後に fetch 系グローバルだけ Node ネイティブへ戻す**。`FormData` だけは jsdom のまま残す（form 要素から FormData を構築するには DOM 実装が必要なため）。`vitest.config.ts` の `environment` にドット始まりの相対パスを渡すとローカルモジュールとして解決される。

### その他の落とし穴

- **`cloudflare:workers` import**: route module が `import { env } from "cloudflare:workers"` を持つため、alias で `test/cloudflare-workers-stub.ts` に向ける。テストでは loader/action を stub で差し替えるので env の中身は実行されない
- **`matchMedia`**: jsdom に無い（ThemeToggle が使用）→ `test/setup.ts` でモック
- **初期ナビゲーションは非同期**: `createRoutesStub` の render 直後は空。最初のクエリは `findBy*`（await）で待つ。loader 付きの stub ルートには `HydrateFallback: () => null` を渡す（未指定だと警告が出る）
- **`<Form>` の `encType`**: `application/x-www-form-urlencoded` を明示する（jsdom の FormData 由来の multipart を undici の Request が解釈できないため）
- **Cmd+Enter のフレーク**: `user.keyboard` は activeElement 依存で揺れる。`fireEvent.keyDown(textarea, { key: "Enter", metaKey: true })` で対象要素へ直接ディスパッチして決定的にする
- **resource route への送信**: フォームが fetcher で `/resources/...` に送る構成のため、stub には画面ルートに加えて**送信先の resource route も登録**する必要がある（無いと 404 でテストが黙って落ちる）

---

## 関連ドキュメント

- `docs/06-development.md` - 開発フロー・コマンド一覧
- `docs/03-architecture.md` - システム構成
