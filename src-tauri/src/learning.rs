use serde_json::Value;
use sqlx::SqlitePool;
use tauri::State;
use tauri_plugin_sql::{DbInstances, DbPool};

pub mod exam;
pub mod material;

const DATABASE: &str = "sqlite:kerno.db";

pub(crate) async fn pool(databases: &DbInstances) -> Result<SqlitePool, String> {
    let connections = databases.0.read().await;
    let Some(DbPool::Sqlite(pool)) = connections.get(DATABASE) else {
        return Err("Хранилище Kerno недоступно.".into());
    };
    Ok(pool.clone())
}

fn storage_error(error: impl std::fmt::Display) -> String {
    eprintln!("Kerno learning storage: {error}");
    "Не удалось записать или прочитать прогресс обучения.".into()
}

#[tauri::command]
pub async fn load_learning(
    databases: State<'_, DbInstances>,
    course_id: String,
) -> Result<Option<Value>, String> {
    let pool = pool(&databases).await?;
    read_progress(&pool, &course_id).await
}

async fn read_progress(pool: &SqlitePool, course_id: &str) -> Result<Option<Value>, String> {
    let data = sqlx::query_scalar::<_, String>(include_str!("learning/load.sql"))
        .bind(course_id)
        .fetch_optional(pool)
        .await
        .map_err(storage_error)?;
    data.map(|json| serde_json::from_str(&json).map_err(storage_error))
        .transpose()
}

#[tauri::command]
pub async fn save_learning(
    databases: State<'_, DbInstances>,
    course: Value,
    modules: Option<Value>,
    revision: i64,
    snapshot: Value,
) -> Result<bool, String> {
    let pool = pool(&databases).await?;
    write_progress(&pool, &course, modules.as_ref(), revision, &snapshot).await
}

async fn write_progress(
    pool: &SqlitePool,
    course: &Value,
    modules: Option<&Value>,
    revision: i64,
    snapshot: &Value,
) -> Result<bool, String> {
    let course_id = course["id"].as_str().ok_or("Курс не указан.")?;
    let mut tx = pool.begin().await.map_err(storage_error)?;

    let changed = if revision == 0 {
        let title = course["title"]
            .as_str()
            .ok_or("Название курса не указано.")?;
        sqlx::query("INSERT INTO courses (id, title, goal, status, created_at) VALUES ($1, $2, $3, 'ACTIVE', strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ON CONFLICT(id) DO NOTHING")
            .bind(course_id)
            .bind(title)
            .bind(course["description"].as_str())
            .execute(&mut *tx)
            .await
            .map_err(storage_error)?;
        sqlx::query("INSERT INTO learning_revisions (course_id, revision) VALUES ($1, 1) ON CONFLICT(course_id) DO NOTHING")
            .bind(course_id)
            .execute(&mut *tx)
            .await
            .map_err(storage_error)?
    } else {
        sqlx::query("UPDATE learning_revisions SET revision = revision + 1 WHERE course_id = $1 AND revision = $2")
            .bind(course_id)
            .bind(revision)
            .execute(&mut *tx)
            .await
            .map_err(storage_error)?
    };

    if changed.rows_affected() == 0 {
        tx.rollback().await.map_err(storage_error)?;
        return Ok(false);
    }

    if revision == 0 {
        let catalog = modules.ok_or("Модули курса не указаны.")?.to_string();
        sqlx::query(include_str!("learning/seed_modules.sql"))
            .bind(course_id)
            .bind(&catalog)
            .execute(&mut *tx)
            .await
            .map_err(storage_error)?;
        sqlx::query(include_str!("learning/seed_lessons.sql"))
            .bind(course_id)
            .bind(&catalog)
            .execute(&mut *tx)
            .await
            .map_err(storage_error)?;
    }

    if let Some(profile) = snapshot
        .get("knowledgeProfile")
        .filter(|value| value.is_object())
    {
        sqlx::query("UPDATE courses SET knowledge_profile_json = $2 WHERE id = $1")
            .bind(course_id)
            .bind(profile.to_string())
            .execute(&mut *tx)
            .await
            .map_err(storage_error)?;
    }

    let data = snapshot.to_string();
    for statement in [
        include_str!("learning/save_lessons.sql"),
        include_str!("learning/save_attempts.sql"),
        include_str!("learning/save_cards.sql"),
        include_str!("learning/save_reviews.sql"),
    ] {
        sqlx::query(statement)
            .bind(course_id)
            .bind(&data)
            .execute(&mut *tx)
            .await
            .map_err(storage_error)?;
    }
    sqlx::query(
        "DELETE FROM flashcards WHERE course_id = $1 AND id IN (
          SELECT value FROM json_each($2, '$.removedCardIds')
        )",
    )
    .bind(course_id)
    .bind(&data)
    .execute(&mut *tx)
    .await
    .map_err(storage_error)?;
    tx.commit().await.map_err(storage_error)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use sqlx::sqlite::SqlitePoolOptions;

    #[test]
    fn progress_is_atomic_and_rejects_stale_updates() {
        tauri::async_runtime::block_on(async {
            let pool = SqlitePoolOptions::new()
                .max_connections(1)
                .connect("sqlite::memory:")
                .await
                .unwrap();
            sqlx::raw_sql(include_str!("../migrations/0001_initial.sql"))
                .execute(&pool)
                .await
                .unwrap();
            sqlx::query("INSERT INTO settings (key, value) VALUES ('model', 'fixture-model')")
                .execute(&pool)
                .await
                .unwrap();
            sqlx::raw_sql(include_str!("../migrations/0002_learning_progress.sql"))
                .execute(&pool)
                .await
                .unwrap();
            // Лестница повторения: без неё save_cards.sql не найдёт level и easy_streak.
            sqlx::raw_sql(include_str!("../migrations/0005_card_ladder.sql"))
                .execute(&pool)
                .await
                .unwrap();
            let course = json!({"id": "course", "title": "Курс"});
            let modules = json!([{
                "id": "module", "order": 1, "title": "Модуль",
                "lessons": [{"id": "lesson", "title": "Урок"}]
            }]);
            assert_eq!(read_progress(&pool, "course").await.unwrap(), None);
            assert!(
                write_progress(&pool, &course, Some(&modules), 0, &json!({}))
                    .await
                    .unwrap()
            );

            let due_at = "2026-11-29T12:00:00.000Z";
            let mut card = json!({
                "id": "card", "lessonId": "missing", "moduleId": "module",
                "sourceType": "LESSON_THESIS", "frontMd": "Q", "backMd": "A", "createdAt": due_at,
                "schedule": {
                    "dueAt": due_at, "stability": 0, "difficulty": 0, "elapsedDays": 0,
                    "scheduledDays": 0, "learningSteps": 0, "reps": 0, "lapses": 0, "state": 0
                }
            });
            let attempt = json!({"attemptId": "attempt", "assessmentId": "quiz", "percent": 100});
            let profile = json!({
                "known_topics": ["Освоенная тема"], "weak_topics": [], "estimated_level": 3
            });
            let mut change = json!({
                "completed": ["lesson"], "attempts": [attempt], "cards": [card], "knowledgeProfile": profile
            });

            assert!(write_progress(&pool, &course, None, 1, &change)
                .await
                .is_err());
            let after_failure = read_progress(&pool, "course").await.unwrap().unwrap();
            assert_eq!(after_failure["revision"], 1);
            assert_eq!(after_failure["snapshot"]["completed"], json!([]));
            assert_eq!(after_failure["snapshot"]["attempts"], json!([]));
            assert_eq!(after_failure["snapshot"]["knowledgeProfile"], Value::Null);

            card["lessonId"] = json!("lesson");
            change["cards"] = json!([card]);
            assert!(write_progress(&pool, &course, None, 1, &change)
                .await
                .unwrap());
            assert!(!write_progress(&pool, &course, None, 1, &change)
                .await
                .unwrap());

            let next_due = "2026-11-29T12:10:00.000Z";
            card["schedule"]["dueAt"] = json!(next_due);
            card["schedule"]["learningSteps"] = json!(1);
            card["schedule"]["reps"] = json!(1);
            card["frontMd"] = json!("Уточнённый вопрос");
            card["backMd"] = json!("Уточнённый ответ");
            let review = json!({
                "id": "review", "cardId": "card", "rating": 3, "reviewedAt": due_at, "nextDueAt": next_due
            });
            assert!(write_progress(
                &pool,
                &course,
                None,
                2,
                &json!({
                    "cards": [card], "reviews": [review]
                })
            )
            .await
            .unwrap());

            let persisted = read_progress(&pool, "course").await.unwrap().unwrap();
            assert_eq!(persisted["revision"], 3);
            assert_eq!(persisted["snapshot"]["completed"], json!(["lesson"]));
            assert_eq!(persisted["snapshot"]["attempts"], json!([attempt]));
            assert_eq!(persisted["snapshot"]["knowledgeProfile"], profile);
            assert_eq!(
                persisted["snapshot"]["cards"][0]["schedule"]["dueAt"],
                next_due
            );
            assert_eq!(
                persisted["snapshot"]["cards"][0]["schedule"]["learningSteps"],
                1
            );
            assert_eq!(persisted["snapshot"]["reviews"], json!([review]));
            assert_eq!(
                persisted["snapshot"]["cards"][0]["frontMd"],
                "Уточнённый вопрос"
            );
            assert_eq!(
                persisted["snapshot"]["cards"][0]["backMd"],
                "Уточнённый ответ"
            );
            let model =
                sqlx::query_scalar::<_, String>("SELECT value FROM settings WHERE key = 'model'")
                    .fetch_one(&pool)
                    .await
                    .unwrap();
            assert_eq!(model, "fixture-model");
            assert!(write_progress(
                &pool,
                &course,
                None,
                3,
                &json!({ "removedCardIds": ["card"] }),
            )
            .await
            .unwrap());
            let deleted = read_progress(&pool, "course").await.unwrap().unwrap();
            assert_eq!(deleted["snapshot"]["cards"], json!([]));
            assert_eq!(deleted["snapshot"]["reviews"], json!([]));
        });
    }
}
