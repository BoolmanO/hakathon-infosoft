use super::{pool, storage_error};
use serde_json::Value;
use sqlx::SqlitePool;
use tauri::State;
use tauri_plugin_sql::DbInstances;

fn variant_id(module_id: &str, variant: u32) -> String {
    format!("{module_id}:exam:{variant}")
}

async fn read_variant(
    db: &SqlitePool,
    course_id: &str,
    module_id: &str,
    variant: u32,
) -> Result<Option<Value>, String> {
    let questions = sqlx::query_scalar::<_, String>(
        "SELECT e.questions_json FROM module_exams e JOIN modules m ON m.id = e.module_id
         WHERE m.course_id = $1 AND m.id = $2 AND e.id = $3 AND e.questions_json IS NOT NULL",
    )
    .bind(course_id)
    .bind(module_id)
    .bind(variant_id(module_id, variant))
    .fetch_optional(db)
    .await
    .map_err(storage_error)?;
    questions
        .map(|json| serde_json::from_str(&json).map_err(storage_error))
        .transpose()
}

async fn write_variant(
    db: &SqlitePool,
    course_id: &str,
    module_id: &str,
    variant: u32,
    questions: &Value,
) -> Result<Value, String> {
    if !questions
        .as_array()
        .is_some_and(|items| (5..=25).contains(&items.len()))
    {
        return Err("Вариант контрольной неполный.".into());
    }
    sqlx::query(
        "INSERT INTO module_exams (id, module_id, questions_json)
         SELECT $3, m.id, $4 FROM modules m
         WHERE m.course_id = $1 AND m.id = $2
           AND EXISTS (SELECT 1 FROM lessons l WHERE l.module_id = m.id)
           AND NOT EXISTS (SELECT 1 FROM lessons l WHERE l.module_id = m.id
                           AND l.status NOT IN ('COMPLETED', 'SKIPPED_BY_DIAGNOSTIC'))
         ON CONFLICT(id) DO NOTHING",
    )
    .bind(course_id)
    .bind(module_id)
    .bind(variant_id(module_id, variant))
    .bind(questions.to_string())
    .execute(db)
    .await
    .map_err(storage_error)?;
    read_variant(db, course_id, module_id, variant)
        .await?
        .ok_or_else(|| "Заверши уроки модуля, чтобы открыть контрольную.".into())
}

#[tauri::command]
pub async fn load_exam_variant(
    databases: State<'_, DbInstances>,
    course_id: String,
    module_id: String,
    variant: u32,
) -> Result<Option<Value>, String> {
    read_variant(&pool(&databases).await?, &course_id, &module_id, variant).await
}

#[tauri::command]
pub async fn save_exam_variant(
    databases: State<'_, DbInstances>,
    course_id: String,
    module_id: String,
    variant: u32,
    questions: Value,
) -> Result<Value, String> {
    write_variant(
        &pool(&databases).await?,
        &course_id,
        &module_id,
        variant,
        &questions,
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn exam_variants_require_completed_lessons_and_keep_the_first_saved_version() {
        tauri::async_runtime::block_on(async {
            let db = SqlitePool::connect("sqlite::memory:").await.unwrap();
            sqlx::raw_sql(include_str!("../../migrations/0001_initial.sql"))
                .execute(&db)
                .await
                .unwrap();
            sqlx::raw_sql(
                "INSERT INTO courses (id, title, created_at) VALUES ('a', 'A', 'now'), ('b', 'B', 'now');
                 INSERT INTO modules (id, course_id, order_index, title) VALUES ('module', 'a', 1, 'Module');
                 INSERT INTO lessons (id, module_id, order_index, title) VALUES ('lesson', 'module', 1, 'Lesson');",
            ).execute(&db).await.unwrap();
            let first = json!([1, 2, 3, 4, 5]);
            let second = json!([6, 7, 8, 9, 10]);
            assert!(write_variant(&db, "a", "module", 0, &first).await.is_err());
            sqlx::query("UPDATE lessons SET status = 'COMPLETED'")
                .execute(&db)
                .await
                .unwrap();
            assert!(write_variant(&db, "b", "module", 0, &first).await.is_err());
            assert_eq!(
                write_variant(&db, "a", "module", 0, &first).await.unwrap(),
                first
            );
            assert_eq!(
                write_variant(&db, "a", "module", 0, &second).await.unwrap(),
                first
            );
            assert_eq!(
                write_variant(&db, "a", "module", 1, &second).await.unwrap(),
                second
            );
            assert_eq!(
                read_variant(&db, "a", "module", 0).await.unwrap(),
                Some(first)
            );
            assert_eq!(read_variant(&db, "b", "module", 1).await.unwrap(), None);
        });
    }
}
