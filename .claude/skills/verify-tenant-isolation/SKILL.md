---
name: verify-tenant-isolation
description: StacX の api ドメイン層（project / tag / star）について「ある User の操作が他人の行を読みも変えもしない」ことを、2 テナントの世界と全 ID 組み合わせで網羅的に検査する。packages/api/src の project / tag / star / db/schema.ts を変更したとき、マルチテナント境界やデータ漏洩が気になるとき、新しいドメイン関数を足したときに使う。
---

# テナント分離の検証（StacX api）

## 検証する性質

**ある User の操作は、他の User が持つ行を読むことも変えることもない。**

破れたときの害: 他人の STAR・案件名（職務経歴の素材そのもの）が読まれる、
または書き換え・削除される。StacX は 1 つの D1 を全 User で共有していて、分離は
WHERE 句の `userId` 条件だけに乗っているので、1 箇所の抜けがそのまま漏洩になる。

## 走らせ方

    cd packages/api && pnpm verify:tenant-isolation

3〜4 秒、31 ケース。`pnpm test` には含まれない（`*.test.ts` しか拾わないため）ので、
下の「対象コード」を触ったら明示的に走らせること。

CI（`.github/workflows/ci.yml`）でも同じコマンドが走る。手元で流し忘れても落ちるが、
`deploy.yml` が CI の成功に相乗りしているため、落ちればデプロイも止まる。

## 何をどこまで検査しているか

実物のコードを workerd + 実 D1 の上で呼ぶ。手で書いたモデルではない。

走査範囲（**この範囲については網羅的**、外は未検証）:

- テナント 2 件（victim / attacker）。各テーブルに 1 行ずつ持つ世界
- `project` / `tag` / `star` の**公開関数すべて**
- 各関数が受け取れる ID スロットそれぞれに victim / attacker の ID を入れた**全組み合わせ**
  （例: `updateStar` は starId × tagIds で 6 通り、`createStar` は projectId × tagIds で 4 通り）
- attacker として呼び、3 点を毎回確認する
  1. victim の ID を 1 つでも含む呼び出しが**拒否**される（`not_found` 系を返す）
  2. victim の行が**1 バイトも変わらない**（全テーブルの行単位スナップショット比較）
  3. 戻り値に victim の ID・本文が**現れない**

範囲外（この検証は何も言わない）:

- 同時実行・競合（1 リクエストずつ逐次に呼ぶ）
- 3 テナント以上、1 テーブルに複数行ある状態
- HTTP 層（`authMiddleware` が `c.var.user.id` を正しく渡すこと）。ここはドメイン関数に
  渡る `userId` が正しい前提で、関数の内側だけを見ている
- `auth/`（Session 発行・Cookie・OIDC）
- `memos` / `star_logs` / `memo_tags`。ADR 0009 の Expand / Contract で写し元として残しているだけで、
  触るドメイン関数がもう無い（Contract のマイグレーションで消える）

## 結果の読み方

落ちたらメッセージがそのまま反例になる。3 つの形がある。

- `... が拒否されなかった: {...}` — 所有チェックが効いていない。括弧内は attacker に返った他人の行
- `... が victim の行に触れた: star_tags(01...) が変更された: ... → ...` — 破壊的書き込みが他人の行に届いた
- `... の戻り値が victim の "..." を含む` — 一覧や単体取得から他人のデータが漏れている

`[victim / attacker]` はスロットごとの持ち主で、左から
ケース表（`test/verification/tenant-isolation.verify.ts` の `slots`）の並び順。

**落ちたら、それは発見であって検証の不具合ではない。** 性質やケース表を緩めて通すのではなく、
`src/` 側の所有チェックを直すこと。意図した仕様変更でケース表が合わなくなった場合だけ、
下の「仕様を変えたとき」に従う。

## 網羅ガード

`describe("網羅ガード")` が 3 ドメインの公開関数一覧とケース表を突き合わせる。
**新しいドメイン関数を足してケース表に書かないと落ちる。** これは想定どおりの落ち方で、
`test/verification/tenant-isolation.verify.ts` の `buildCases` にケースを 1 つ足して直す。
追加するときに決めるのは 2 つだけ:

- `slots`: その関数が受け取れる ID スロットと、各スロットの候補（`of("victim", ...)` / `of("attacker", ...)`）
- `denied`: victim の ID を含むとき「拒否」と呼べる戻り値の形

## ファイル

| ファイル | 役割 |
|---|---|
| `packages/api/test/verification/tenant-isolation.verify.ts` | 性質・ケース表・3 つの判定 |
| `packages/api/test/verification/world.ts` | 2 テナントの世界づくり・スナップショット・差分の言語化 |
| `packages/api/vitest.verify.config.ts` | `*.verify.ts` だけを拾う vitest 設定 |

## 対象コード（カバレッジ記録）

この検証が覆っているのは次のファイル。ここを変えたら走らせる。

| ファイル | 覆っている範囲 |
|---|---|
| `packages/api/src/project/project.ts` | `createProject` / `listProjects` / `getProject` / `updateProject` / `deleteProject` |
| `packages/api/src/tag/tag.ts` | `createTag` / `listTags` / `updateTag` / `deleteTag` |
| `packages/api/src/star/star.ts` | `createStar` / `listStars` / `getStar` / `updateStar` / `deleteStar`（内部の `ownsProject` / `ownsAllTags` 含む） |
| `packages/api/src/db/schema.ts` | `users` / `projects` / `tags` / `stars` / `star_tags` の `user_id` と FK cascade |

**最後にコードとの一致を確認したコミット: `5767e86ffaa2dcc1528cf433d27a2fb691a3980a`**

このコミットより後に上の表のファイルが変わっているなら、検証がいまのコードを
describe できているか確かめ直すこと（`git diff 5767e86f..HEAD -- packages/api/src/project packages/api/src/tag packages/api/src/star packages/api/src/db/schema.ts`）。
確認できたらこの行のコミットを進める。**走って通っただけで進めないこと** — 関数が増えたり
所有の持ち方が変わったりしたときは、通っていても検証が追いついていないことがある。

## 仕様を変えたとき

所有の仕様そのものを変えた場合（例: Project を複数 User で共有できるようにした）は、
ケース表の `denied` を先に書き換えてから `src/` を直す。そのうえで
**壊して落ちることを一度確かめる**こと。所有チェックを 1 つ削って
`pnpm verify:tenant-isolation` が落ちなければ、その検証はもう何も守っていない。
