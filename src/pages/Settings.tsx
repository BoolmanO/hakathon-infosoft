import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadLlmSettings, normalizeLlmBaseUrl, saveLlmSettings } from "@/lib/llm-settings";

export function Settings() {
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [token, setToken] = useState("");
  const [savedBaseUrl, setSavedBaseUrl] = useState("");
  const [hasToken, setHasToken] = useState(false);
  const [removeToken, setRemoveToken] = useState(false);
  const [busy, setBusy] = useState(true);
  const [urlError, setUrlError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let active = true;
    loadLlmSettings()
      .then((settings) => {
        if (!active) return;
        setBaseUrl(settings.baseUrl);
        setSavedBaseUrl(settings.baseUrl);
        setModel(settings.model);
        setHasToken(settings.hasToken);
      })
      .catch(() => {
        if (active) setStatus("Не удалось загрузить настройки.");
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setStatus("");
    setUrlError("");

    const trimmedModel = model.trim();
    if (!trimmedModel) {
      setStatus("Укажи название модели.");
      return;
    }

    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeLlmBaseUrl(baseUrl);
    } catch {
      setUrlError("Укажи базовый HTTP(S)-адрес, например https://api.example.com/v1.");
      return;
    }

    const enteredToken = token.trim();
    const nextToken = enteredToken || (removeToken ? "" : null);

    setBusy(true);
    try {
      await saveLlmSettings(normalizedUrl, trimmedModel, nextToken);
      setHasToken(Boolean(enteredToken || (!removeToken && hasToken && normalizedUrl === savedBaseUrl)));
      setSavedBaseUrl(normalizedUrl);
      setBaseUrl(normalizedUrl);
      setModel(trimmedModel);
      setToken("");
      setRemoveToken(false);
      setStatus("Настройки сохранены.");
    } catch {
      setStatus("Не удалось сохранить настройки.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel max-w-xl" aria-labelledby="llm-settings-heading">
      <h2 id="llm-settings-heading" className="text-lg font-semibold">Провайдер ИИ</h2>
      <form className="mt-4 space-y-4" onSubmit={save} onChange={() => setStatus("")}>
        <fieldset className="min-w-0 space-y-4" disabled={busy}>
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="llm-model">Название модели</label>
            <Input
              id="llm-model"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="Идентификатор модели у провайдера"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="llm-base-url">URL OpenAI-совместимого API</label>
            <Input
              id="llm-base-url"
              type="url"
              value={baseUrl}
              onChange={(event) => { setBaseUrl(event.target.value); setUrlError(""); }}
              placeholder="https://api.example.com/v1"
              aria-invalid={urlError ? true : undefined}
              aria-describedby={urlError ? "llm-url-error" : undefined}
              autoComplete="off"
              spellCheck={false}
              required
            />
            {urlError && <p id="llm-url-error" className="wrap-break-word text-xs text-review" role="alert">{urlError}</p>}
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="llm-token">Токен API</label>
            <Input
              id="llm-token"
              type="password"
              value={token}
              onChange={(event) => { setToken(event.target.value); setRemoveToken(false); }}
              placeholder={hasToken && !removeToken ? "Токен сохранён" : undefined}
              aria-describedby="llm-token-hint"
              autoComplete="off"
              spellCheck={false}
            />
            <p id="llm-token-hint" className="text-xs text-muted">
              {hasToken ? "При смене URL введи токен для нового провайдера." : "Оставь пустым, если провайдер работает без токена."}
            </p>
            {hasToken && !token && (
              <label className="flex cursor-pointer items-baseline gap-2 text-sm">
                <input
                  className="peer focus-visible:outline-none"
                  type="checkbox"
                  checked={removeToken}
                  onChange={(event) => setRemoveToken(event.target.checked)}
                />
                <span className="peer-focus-visible:underline peer-focus-visible:underline-offset-4">Удалить сохранённый токен</span>
              </label>
            )}
          </div>

          <Button type="submit">Сохранить</Button>
        </fieldset>
        <p role="status" className="text-sm text-muted empty:hidden">{busy ? "Подожди…" : status}</p>
      </form>
    </section>
  );
}
