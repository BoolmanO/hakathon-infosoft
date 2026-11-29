import Database from "@tauri-apps/plugin-sql";

export type LlmSettings = {
  baseUrl: string;
  model: string;
  hasToken: boolean;
};

export async function loadLlmSettings(): Promise<LlmSettings> {
  const rows = await Database.get("sqlite:kerno.db").select<Array<{ key: string; value: string }>>(
    `SELECT key, CASE WHEN key = 'api_key' THEN CAST(value <> '' AS TEXT) ELSE value END AS value
     FROM settings
     WHERE key IN ('base_url', 'model', 'api_key')`,
  );
  const values = new Map(rows.map(({ key, value }) => [key, value]));

  return {
    baseUrl: values.get("base_url") ?? "",
    model: values.get("model") ?? "",
    hasToken: values.get("api_key") === "1",
  };
}

export async function saveLlmSettings(baseUrl: string, model: string, token: string | null) {
  // A null token preserves the existing key only for the same endpoint.
  await Database.get("sqlite:kerno.db").execute(
    `INSERT INTO settings (key, value)
     SELECT 'api_key', COALESCE($3, (
       SELECT value FROM settings WHERE key = 'api_key'
       AND (SELECT value FROM settings WHERE key = 'base_url') = $1
     ), '')
     UNION ALL SELECT 'base_url', $1
     UNION ALL SELECT 'model', $2 WHERE true
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [baseUrl, model, token],
  );
}

export function normalizeLlmBaseUrl(input: string) {
  const url = new URL(input.trim());

  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.hash) {
    throw new Error("Invalid API base URL");
  }

  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.href;
}
