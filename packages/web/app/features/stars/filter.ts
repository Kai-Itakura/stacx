import type { StarState } from "./schema";

/** STAR 一覧の切り替え。仕様（画面 3）どおり すべて / 未解決 / 完成 の 3 つだけ。 */
export type StarFilter = "all" | "unresolved" | "complete";

export function parseStarFilter(value: string | null): StarFilter {
  return value === "unresolved" || value === "complete" ? value : "all";
}

export function matchesFilter(state: StarState, filter: StarFilter): boolean {
  return filter === "all" || state === filter;
}

export function countByFilter(states: StarState[]): Record<StarFilter, number> {
  return {
    all: states.length,
    unresolved: states.filter((s) => s === "unresolved").length,
    complete: states.filter((s) => s === "complete").length,
  };
}
