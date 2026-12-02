import Database from "@tauri-apps/plugin-sql";

export type LlmSettings = {
  baseUrl: string;
  model: string;
  fastModel: string;
  hasToken: boolean;
  token: string;
};

export async function loadLlmSettings(): Promise<LlmSettings> {
  const rows = await Database.get("sqlite:kerno.db").select<Array<{ key: string; value: string }>>(
    `SELECT key, value
     FROM settings
     WHERE key IN ('base_url', 'model', 'model_fast', 'api_key')`,
  );
  const values = new Map(rows.map(({ key, value }) => [key, value]));

  return {
    baseUrl: values.get("base_url") ?? "",
    model: values.get("model") ?? "",
    fastModel: values.get("model_fast") ?? "",
    hasToken: Boolean(values.get("api_key")),
    token: values.get("api_key") ?? "",
  };
}

export async function saveLlmSettings(baseUrl: string, model: string, fastModel: string, token: string | null) {
  // A null token preserves the existing key only for the same endpoint.
  await Database.get("sqlite:kerno.db").execute(
    `INSERT INTO settings (key, value)
     SELECT 'api_key', COALESCE($3, (
       SELECT value FROM settings WHERE key = 'api_key'
       AND (SELECT value FROM settings WHERE key = 'base_url') = $1
     ), '')
     UNION ALL SELECT 'base_url', $1
     UNION ALL SELECT 'model', $2
     UNION ALL SELECT 'model_fast', $4
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [baseUrl, model, token, fastModel],
  );
}

export function normalizeLlmBaseUrl(input: string) {
  const url = new URL(input.trim());

  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || url.search || url.hash) {
    throw new Error("Invalid API base URL");
  }

  url.pathname = url.pathname.replace(/\/+$/, "");
  return url.href;
}
