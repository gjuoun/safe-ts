/**
 * Where the catalog lives. Defaults to the public demo host; `nsh run` points at the local mock
 * backend with `DSH_CATALOG_BASE=http://127.0.0.1:8788` (granted in nsh.json capabilities.process.env).
 */
export const CATALOG_BASE = process.env.DSH_CATALOG_BASE ?? "https://api.restful-api.dev";
