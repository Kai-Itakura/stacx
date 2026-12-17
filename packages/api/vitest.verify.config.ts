import { defineWorkersConfig, readD1Migrations } from "@cloudflare/vitest-pool-workers/config";

// 形式検証（test/verification/*.verify.ts）専用の設定。
// 通常の `pnpm test` は *.test.ts しか拾わないため、ここで include を切り替える。
export default defineWorkersConfig(async () => {
  const migrationsPath = new URL("./src/db/migrations", import.meta.url).pathname;
  const migrations = await readD1Migrations(migrationsPath);

  return {
    test: {
      include: ["test/verification/**/*.verify.ts"],
      setupFiles: ["./test/apply-migrations.ts"],
      poolOptions: {
        workers: {
          singleWorker: true,
          wrangler: { configPath: "./wrangler.toml" },
          miniflare: {
            bindings: {
              TEST_MIGRATIONS: migrations,
              GOOGLE_CLIENT_ID: "test-client-id",
              GOOGLE_CLIENT_SECRET: "test-client-secret",
            },
          },
        },
      },
    },
  };
});
