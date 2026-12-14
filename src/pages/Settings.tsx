import { useEffect, useRef, useState, type FormEvent } from "react";
import Eye from "lucide-react/icons/eye";
import EyeOff from "lucide-react/icons/eye-off";
import Cpu from "lucide-react/icons/cpu";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pingProvider } from "@/lib/llm";
import { loadLlmSettings, normalizeLlmBaseUrl, saveLlmSettings } from "@/lib/llm-settings";

export function Settings({ courseSetup = false }: { courseSetup?: boolean }) {
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [fastModel, setFastModel] = useState("");
  const [token, setToken] = useState("");
  const [tokenEdited, setTokenEdited] = useState(false);
  const [savedBaseUrl, setSavedBaseUrl] = useState("");
  const [hasToken, setHasToken] = useState(false);
  const [removeToken, setRemoveToken] = useState(false);
  const [busy, setBusy] = useState<"loading" | "saving" | "verifying" | null>("loading");
  const [urlError, setUrlError] = useState("");
  const [status, setStatus] = useState("");
  const [statusIsError, setStatusIsError] = useState(false);
  // Токен скрыт по умолчанию; кнопка показывает его и сразу прячет обратно.
  const [tokenVisible, setTokenVisible] = useState(false);
  const hideTokenTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => {
    window.clearTimeout(hideTokenTimer.current);
  }, []);

  function revealToken() {
    window.clearTimeout(hideTokenTimer.current);
    setTokenVisible(true);
    hideTokenTimer.current = window.setTimeout(() => setTokenVisible(false), 2000);
  }

  function hideToken() {
    window.clearTimeout(hideTokenTimer.current);
    setTokenVisible(false);
  }

  useEffect(() => {
    let active = true;
    loadLlmSettings()
      .then((settings) => {
        if (!active) return;
        setBaseUrl(settings.baseUrl);
        setSavedBaseUrl(settings.baseUrl);
        setModel(settings.model);
        setFastModel(settings.fastModel);
        setHasToken(settings.hasToken);
        // Сохранённый токен сразу показываем в поле, но под звёздочками.
        setToken(settings.token);
      })
      .catch(() => {
        if (active) {
          setStatusIsError(true);
          setStatus("Не удалось загрузить настройки.");
        }
      })
      .finally(() => {
        if (active) setBusy(null);
      });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setStatus("");
    setStatusIsError(false);
    setUrlError("");

    const verify = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "verify";
    const trimmedFastModel = fastModel.trim();
    const trimmedModel = model.trim();
    if (!trimmedModel) {
      setStatusIsError(true);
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
    const nextToken = tokenEdited ? enteredToken : removeToken ? "" : null;

    setBusy(verify ? "verifying" : "saving");
    let saved = false;
    try {
      await saveLlmSettings(normalizedUrl, trimmedModel, trimmedFastModel, nextToken);
      saved = true;
      const stillHasToken = Boolean(nextToken || (nextToken === null && hasToken && normalizedUrl === savedBaseUrl));
      setHasToken(stillHasToken);
      setSavedBaseUrl(normalizedUrl);
      setBaseUrl(normalizedUrl);
      setModel(trimmedModel);
      setFastModel(trimmedFastModel);
      if (!stillHasToken) setToken("");
      if (nextToken) setToken(nextToken);
      setTokenEdited(false);
      setRemoveToken(false);
      setTokenVisible(false);
      if (verify) {
        await pingProvider();
        if (trimmedFastModel && trimmedFastModel !== trimmedModel) await pingProvider("fast");
      }
      setStatus(verify ? "Настройки сохранены. Подключение работает." : "Настройки сохранены.");
    } catch (error) {
      setStatusIsError(true);
      setStatus(saved
        ? `Настройки сохранены. Проверка не прошла. ${error instanceof Error ? error.message : "Провайдер не ответил."}`
        : "Не удалось сохранить настройки.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel settings-panel" aria-labelledby="llm-settings-heading">
      <h2 id="llm-settings-heading" className="flex items-center gap-2 text-xl font-semibold tracking-tight"><Cpu aria-hidden="true" className="size-5 text-primary" />Провайдер ИИ</h2>
      <p className="mt-(--space-6) text-sm text-muted">
        {courseSetup
          ? "Чтобы создать курс, укажи адрес API и модель. После сохранения вернись к курсам."
          : "Kerno использует этот API для планов курсов, уроков и проверочных заданий."}
      </p>
      <form className="mt-(--space-12) space-y-(--space-12)" onSubmit={save} onChange={() => setStatus("")} aria-busy={Boolean(busy)}>
        <fieldset className="min-w-0 space-y-(--space-12)" disabled={Boolean(busy)}>
          <div className="space-y-(--space-6)">
            <label className="text-sm font-medium" htmlFor="llm-model">Основная модель</label>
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

          <div className="space-y-(--space-6)">
            <label className="text-sm font-medium" htmlFor="llm-fast-model">Быстрая модель</label>
            <Input
              id="llm-fast-model"
              value={fastModel}
              onChange={(event) => setFastModel(event.target.value)}
              placeholder="По умолчанию используется основная"
              autoComplete="off"
              spellCheck={false}
            />
          </div>

          <div className="space-y-(--space-6)">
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
            {urlError && <p id="llm-url-error" className="wrap-break-word text-xs text-error" role="alert">{urlError}</p>}
          </div>

          <div className="space-y-(--space-6)">
            <label className="text-sm font-medium" htmlFor="llm-token">Токен API</label>
            <div className="flex items-center gap-(--space-6)">
              <Input
                id="llm-token"
                type={tokenVisible ? "text" : "password"}
                className="min-w-0 flex-1"
                value={token}
                onChange={(event) => { setToken(event.target.value); setTokenEdited(true); setRemoveToken(false); }}
                placeholder={hasToken && !removeToken ? "Токен сохранён" : undefined}
                aria-describedby="llm-token-hint"
                autoComplete="off"
                spellCheck={false}
              />
              <Button
                type="button"
                variant="outline"
                className="size-10 shrink-0 p-0"
                aria-label={tokenVisible ? "Скрыть токен" : "Показать токен"}
                aria-pressed={tokenVisible}
                onClick={tokenVisible ? hideToken : revealToken}
              >
                {tokenVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              </Button>
            </div>
            <p id="llm-token-hint" className="text-xs text-muted">
              {hasToken ? "При смене URL введи токен для нового провайдера." : "Оставь пустым, если провайдер работает без токена."}
            </p>
            {hasToken && !token && (
              <label className="flex cursor-pointer items-baseline gap-(--space-6) text-sm">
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

          <div className="flex flex-wrap gap-(--space-6)">
            <Button type="submit">Сохранить</Button>
            <Button type="submit" variant="outline" value="verify">Сохранить и проверить подключение</Button>
          </div>
        </fieldset>
      </form>
      <p role="status" className={`mt-(--space-12) wrap-anywhere text-sm empty:hidden ${statusIsError ? "text-error" : "text-muted"}`}>
        {busy === "loading" ? "Загружаем настройки…" : busy === "saving" ? "Сохраняем настройки…"
          : busy === "verifying" ? "Проверяем подключение к API…" : status}
      </p>
      {courseSetup && <Button asChild variant="outline" className="mt-(--space-12)"><a href="#/courses">Вернуться к курсам</a></Button>}
    </section>
  );
}
