/**
 * Where the catalog lives. Defaults to the local mock backend in `apps/mock-api` (start it with
 * `bun run dev` there); `DSH_CATALOG_BASE` points the app at another host, granted in nsh.json.
 */
export const CATALOG_BASE = process.env.DSH_CATALOG_BASE ?? "http://127.0.0.1:8788";
