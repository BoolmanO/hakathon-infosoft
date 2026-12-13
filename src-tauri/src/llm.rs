use reqwest::{header::RETRY_AFTER, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::SqlitePool;
use std::time::Duration;
use tauri::State;
use tauri_plugin_sql::{DbInstances, DbPool};

const DATABASE: &str = "sqlite:kerno.db";
const DEFAULT_RETRY_DELAY: Duration = Duration::from_secs(3);
const MAX_RATE_LIMIT_RETRY_DELAY: Duration = Duration::from_secs(15);

fn retry_delay(status: StatusCode, retry_after: Option<&str>) -> Option<Duration> {
    match status {
        StatusCode::TOO_MANY_REQUESTS => {
            let Some(retry_after) = retry_after else {
                return Some(DEFAULT_RETRY_DELAY);
            };
            // Only retry automatically if we can honor the server's wait without
            // keeping the UI waiting too long. Do not retry early on HTTP dates
            // or on an unparseable value.
            let delay = Duration::from_secs(retry_after.trim().parse::<u64>().ok()?);
            (delay <= MAX_RATE_LIMIT_RETRY_DELAY).then_some(delay)
        }
        StatusCode::BAD_GATEWAY | StatusCode::SERVICE_UNAVAILABLE | StatusCode::GATEWAY_TIMEOUT => {
            Some(DEFAULT_RETRY_DELAY)
        }
        _ => None,
    }
}

fn rate_limit_message(retry_after: Option<&str>) -> String {
    let wait = retry_after
        .and_then(|value| value.trim().parse::<u64>().ok())
        .filter(|seconds| *seconds > 0)
        .map_or_else(
            || "Дай провайдеру время и попробуй снова.".to_owned(),
            |seconds| format!("Провайдер просит подождать {seconds} сек."),
        );
    format!(
        "Провайдер ограничил запросы (429). {wait} Если лимит не снимается, проверь квоту модели."
    )
}

fn http_error(error: impl std::fmt::Display) -> String {
    eprintln!("Kerno LLM http: {error}");
    "Не удалось связаться с провайдером ИИ.".into()
}

pub(super) async fn pool(databases: &DbInstances) -> Result<SqlitePool, String> {
    let connections = databases.0.read().await;
    let Some(DbPool::Sqlite(pool)) = connections.get(DATABASE) else {
        return Err("Хранилище Kerno недоступно.".into());
    };
    Ok(pool.clone())
}

pub(super) async fn settings(
    pool: &SqlitePool,
    fast: bool,
) -> Result<(String, String, String), String> {
    let rows = sqlx::query_as::<_, (String, String)>(
        "SELECT key, value FROM settings WHERE key IN ('base_url', 'model', 'model_fast', 'api_key')",
    )
    .fetch_all(pool)
    .await
    .map_err(http_error)?;

    let mut base_url = String::new();
    let mut model = String::new();
    let mut fast_model = String::new();
    let mut token = String::new();
    for (key, value) in rows {
        match key.as_str() {
            "base_url" => base_url = value,
            "model" => model = value,
            "model_fast" => fast_model = value,
            "api_key" => token = value,
            _ => {}
        }
    }

    if fast && !fast_model.trim().is_empty() {
        model = fast_model;
    }
    if base_url.is_empty() {
        return Err("Сначала укажи адрес API в настройках.".into());
    }
    if model.is_empty() {
        return Err("Сначала укажи название модели в настройках.".into());
    }
    Ok((base_url, model, token))
}

/// Один разговор с OpenAI-совместимым провайдером.
/// Ключ не покидает Rust: фронтенд передаёт только сообщения.
#[derive(Deserialize)]
pub struct ChatMessage {
    pub role: String,
    pub content: String,
}

#[derive(Serialize)]
pub struct ChatReply {
    pub content: String,
}

#[tauri::command]
pub async fn llm_chat(
    databases: State<'_, DbInstances>,
    messages: Vec<ChatMessage>,
    model_kind: Option<String>,
) -> Result<ChatReply, String> {
    let pool = pool(&databases).await?;
    let (base_url, model, token) = settings(&pool, model_kind.as_deref() == Some("fast")).await?;

    let body = json!({
        "model": model,
        "messages": messages
            .iter()
            .map(|m| json!({ "role": m.role, "content": m.content }))
            .collect::<Vec<_>>(),
        "temperature": 0.4,
    });

    let client = reqwest::Client::builder()
        .connect_timeout(Duration::from_secs(15))
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(http_error)?;
    let candidates = endpoints(&base_url);
    let mut last_error = String::new();

    for (index, endpoint) in candidates.iter().enumerate() {
        let request = client.post(endpoint).json(&body);
        let request = if token.is_empty() {
            request
        } else {
            request.bearer_auth(&token)
        };
        let retry = request.try_clone();
        let response = request.send().await;
        let delay = match &response {
            Ok(reply) => retry_delay(
                reply.status(),
                reply
                    .headers()
                    .get(RETRY_AFTER)
                    .map(|value| value.to_str().unwrap_or_default()),
            ),
            Err(error) if error.is_connect() => Some(DEFAULT_RETRY_DELAY),
            Err(_) => None,
        };
        let response = match (delay, retry) {
            (Some(delay), Some(retry)) => {
                tokio::time::sleep(delay).await;
                retry.send().await
            }
            _ => response,
        }
        .map_err(http_error)?;

        let status = response.status();
        if status == StatusCode::TOO_MANY_REQUESTS {
            return Err(rate_limit_message(
                response
                    .headers()
                    .get(RETRY_AFTER)
                    .and_then(|value| value.to_str().ok()),
            ));
        }
        if status == StatusCode::UNAUTHORIZED {
            let message = if token.is_empty() {
                "Провайдер ИИ требует токен API (401). Добавь его в настройках Kerno."
            } else {
                "Провайдер ИИ отклонил токен API (401). Обнови токен в настройках Kerno."
            };
            return Err(message.into());
        }

        // Читаем тело текстом: у 404 бывает пустой ответ, и `.json()` падал
        // с невнятным "error decoding response body".
        let raw = response.text().await.map_err(http_error)?;

        if status.is_success() {
            let payload: Value = serde_json::from_str(&raw)
                .map_err(|_| format!("Провайдер вернул не JSON: {}", snippet(&raw)))?;
            let content = payload["choices"][0]["message"]["content"]
                .as_str()
                .ok_or_else(|| format!("Провайдер вернул ответ без текста: {}", snippet(&raw)))?
                .to_string();
            return Ok(ChatReply { content });
        }

        let detail = serde_json::from_str::<Value>(&raw)
            .ok()
            .and_then(|payload| payload["error"]["message"].as_str().map(str::to_string))
            .unwrap_or_else(|| {
                if raw.trim().is_empty() {
                    "пустой ответ".to_string()
                } else {
                    snippet(&raw)
                }
            });
        eprintln!("Kerno LLM {status} {endpoint}: {detail}");
        last_error = format!("Провайдер ответил ошибкой {status} по адресу {endpoint}: {detail}");

        // При 404 проверяем запасной вариант базового адреса.
        if status != StatusCode::NOT_FOUND || index + 1 == candidates.len() {
            break;
        }
    }

    Err(last_error)
}

/// Адреса для запроса: указанный в настройках и запасной без сегмента `/api`.
/// Некоторые провайдеры публикуют API по `/v1`, хотя в настройках пишут `/api/v1`.
pub(super) fn endpoints(base_url: &str) -> Vec<String> {
    let trimmed = base_url.trim().trim_end_matches('/');
    let mut list = vec![format!("{trimmed}/chat/completions")];
    if let Some(stripped) = trimmed.strip_suffix("/api/v1") {
        list.push(format!("{stripped}/v1/chat/completions"));
    }
    list
}

fn snippet(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return "пустой ответ".into();
    }
    let short: String = trimmed.chars().take(180).collect();
    if trimmed.chars().count() > 180 {
        format!("{short}…")
    } else {
        short
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn honors_short_retry_after_and_preserves_default_when_absent() {
        let status = StatusCode::TOO_MANY_REQUESTS;
        assert_eq!(
            retry_delay(status, Some(" 7 ")),
            Some(Duration::from_secs(7))
        );
        assert_eq!(retry_delay(status, Some("0")), Some(Duration::ZERO));
        assert_eq!(
            retry_delay(status, Some("15")),
            Some(MAX_RATE_LIMIT_RETRY_DELAY)
        );
        assert_eq!(retry_delay(status, None), Some(DEFAULT_RETRY_DELAY));
    }

    #[test]
    fn does_not_retry_before_long_or_unparseable_retry_after() {
        let status = StatusCode::TOO_MANY_REQUESTS;
        for value in [
            "16",
            "86400",
            "",
            "invalid",
            "Wed, 21 Oct 2037 07:28:00 GMT",
        ] {
            assert_eq!(retry_delay(status, Some(value)), None, "{value}");
        }
    }

    #[test]
    fn retains_existing_retry_policy_for_other_statuses() {
        for status in [
            StatusCode::BAD_GATEWAY,
            StatusCode::SERVICE_UNAVAILABLE,
            StatusCode::GATEWAY_TIMEOUT,
        ] {
            assert_eq!(retry_delay(status, None), Some(DEFAULT_RETRY_DELAY));
        }
        assert_eq!(retry_delay(StatusCode::UNAUTHORIZED, None), None);
        assert_eq!(retry_delay(StatusCode::NOT_FOUND, None), None);
    }

    #[test]
    fn rate_limit_message_includes_wait_and_quota_guidance() {
        let error = rate_limit_message(Some("60"));
        assert!(error.contains("429"));
        assert!(error.contains("60 сек."));
        assert!(error.contains("квоту"));
        assert!(!rate_limit_message(Some("invalid")).contains("invalid"));
    }
}
