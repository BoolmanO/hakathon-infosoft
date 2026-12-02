use super::{pool, storage_error};
use serde_json::Value;
use sqlx::SqlitePool;
use tauri::State;
use tauri_plugin_sql::DbInstances;

async fn read_material(
    db: &SqlitePool,
    course_id: &str,
    lesson_id: &str,
) -> Result<Option<Value>, String> {
    let material = sqlx::query_scalar::<_, String>(
        "SELECT json_object(
            'format', lesson.content_format, 'contentMd', lesson.content_md,
            'objectives', json(lesson.objectives_json), 'quiz', json(lesson.quiz_json),
            'theses', json(lesson.theses_json), 'citations', json(lesson.citations_json)
         ) FROM lessons lesson JOIN modules module ON module.id = lesson.module_id
         WHERE module.course_id = $1 AND lesson.id = $2 AND lesson.content_md IS NOT NULL",
    )
    .bind(course_id)
    .bind(lesson_id)
    .fetch_optional(db)
    .await
    .map_err(storage_error)?;
    material
        .map(|json| serde_json::from_str(&json).map_err(storage_error))
        .transpose()
}

fn array_json(material: &Value, field: &str) -> Result<String, String> {
    material
        .get(field)
        .filter(|value| value.is_array())
        .map(Value::to_string)
        .ok_or_else(|| "Методист вернул неполный урок.".into())
}

async fn write_material(
    db: &SqlitePool,
    course_id: &str,
    lesson_id: &str,
    material: &Value,
) -> Result<Value, String> {
    let format = match material["format"].as_str() {
        Some("markdown") => "markdown",
        Some("text") => "text",
        _ => return Err("Формат урока не поддерживается.".into()),
    };
    let body = material["contentMd"]
        .as_str()
        .filter(|body| !body.trim().is_empty())
        .ok_or("Материал урока пуст.")?;

    sqlx::query(
        "UPDATE lessons SET content_format = $3, content_md = $4, objectives_json = $5,
                quiz_json = $6, theses_json = $7, citations_json = $8
         WHERE id = $2 AND content_md IS NULL AND module_id IN
                (SELECT id FROM modules WHERE course_id = $1)",
    )
    .bind(course_id)
    .bind(lesson_id)
    .bind(format)
    .bind(body)
    .bind(array_json(material, "objectives")?)
    .bind(array_json(material, "quiz")?)
    .bind(array_json(material, "theses")?)
    .bind(array_json(material, "citations")?)
    .execute(db)
    .await
    .map_err(storage_error)?;

    read_material(db, course_id, lesson_id)
        .await?
        .ok_or_else(|| "Урок не найден.".into())
}

#[tauri::command]
pub async fn load_lesson_material(
    databases: State<'_, DbInstances>,
    course_id: String,
    lesson_id: String,
) -> Result<Option<Value>, String> {
    read_material(&pool(&databases).await?, &course_id, &lesson_id).await
}

#[tauri::command]
pub async fn save_lesson_material(
    databases: State<'_, DbInstances>,
    course_id: String,
    lesson_id: String,
    material: Value,
) -> Result<Value, String> {
    write_material(&pool(&databases).await?, &course_id, &lesson_id, &material).await
}

#[tauri::command]
pub async fn delete_planned_course(
    databases: State<'_, DbInstances>,
    course_id: String,
) -> Result<(), String> {
    if !course_id.starts_with("course-") {
        return Err("Этот курс нельзя удалить.".into());
    }
    sqlx::query("DELETE FROM courses WHERE id = $1")
        .bind(course_id)
        .execute(&pool(&databases).await?)
        .await
        .map_err(storage_error)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn lesson_cache_keeps_first_material_and_checks_course_ownership() {
        tauri::async_runtime::block_on(async {
            let db = SqlitePool::connect("sqlite::memory:").await.unwrap();
            sqlx::raw_sql(include_str!("../../migrations/0001_initial.sql"))
                .execute(&db)
                .await
                .unwrap();
            sqlx::raw_sql(
                "INSERT INTO courses (id, title, created_at) VALUES ('course-a', 'A', 'now'), ('course-b', 'B', 'now');
                 INSERT INTO modules (id, course_id, order_index, title) VALUES ('module', 'course-a', 1, 'Module');
                 INSERT INTO lessons (id, module_id, order_index, title) VALUES ('lesson', 'module', 1, 'Lesson');",
            )
            .execute(&db)
            .await
            .unwrap();
            sqlx::raw_sql(include_str!("../../migrations/0003_lesson_material.sql"))
                .execute(&db)
                .await
                .unwrap();

            assert_eq!(
                read_material(&db, "course-a", "lesson").await.unwrap(),
                None
            );
            let material = json!({
                "format": "markdown", "contentMd": "## Cached", "objectives": ["Study"],
                "quiz": [{"id": "q1"}], "theses": [{"id": "t1"}], "citations": []
            });
            let invalid = json!({ "format": "text", "contentMd": "Incomplete" });
            assert!(write_material(&db, "course-a", "lesson", &invalid)
                .await
                .is_err());
            assert!(write_material(&db, "course-b", "lesson", &material)
                .await
                .is_err());
            assert_eq!(
                read_material(&db, "course-a", "lesson").await.unwrap(),
                None
            );
            assert_eq!(
                write_material(&db, "course-a", "lesson", &material)
                    .await
                    .unwrap(),
                material
            );

            let mut later = material.clone();
            later["contentMd"] = json!("A second result");
            assert_eq!(
                write_material(&db, "course-a", "lesson", &later)
                    .await
                    .unwrap(),
                material
            );
            assert_eq!(
                read_material(&db, "course-b", "lesson").await.unwrap(),
                None
            );
            assert_eq!(
                read_material(&db, "course-a", "lesson").await.unwrap(),
                Some(material)
            );
        });
    }
}
