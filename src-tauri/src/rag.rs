use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use tauri::{ipc::Channel, State};
use tauri_plugin_sql::DbInstances;

#[derive(Deserialize)]
pub struct ParsedChunk {
    content: String,
    page_number: Option<i64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedDocument {
    document_id: String,
    course_id: String,
    filename: String,
    file_type: String,
    created_at: String,
    chunks: Vec<ParsedChunk>,
}

#[derive(Clone, Serialize)]
pub struct ImportProgress {
    stage: &'static str,
    completed: usize,
    total: usize,
}

fn storage_error(error: impl std::fmt::Display) -> String {
    eprintln!("Kerno document storage: {error}");
    "Не удалось записать документ в базу знаний.".into()
}

#[tauri::command]
pub async fn replace_rag_document(
    databases: State<'_, DbInstances>,
    document: PreparedDocument,
    on_progress: Channel<ImportProgress>,
) -> Result<(), String> {
    let pool = crate::learning::pool(&databases).await?;
    write_document(&pool, &document, |progress| {
        // Закрытие панели прогресса не отменяет запись документа.
        let _ = on_progress.send(progress);
    })
    .await
}

async fn write_document(
    pool: &SqlitePool,
    document: &PreparedDocument,
    notify: impl Fn(ImportProgress),
) -> Result<(), String> {
    let is_pdf = document.file_type == "pdf";
    if document.document_id.trim().is_empty()
        || document.course_id.trim().is_empty()
        || document.filename.trim().is_empty()
        || document.created_at.trim().is_empty()
        || !matches!(document.file_type.as_str(), "pdf" | "txt" | "md")
        || document.chunks.is_empty()
        || document.chunks.iter().any(|chunk| {
            chunk.content.is_empty()
                || chunk.content.encode_utf16().count() > 1200
                || if is_pdf {
                    !matches!(chunk.page_number, Some(page) if page >= 1)
                } else {
                    chunk.page_number.is_some()
                }
        })
    {
        return Err("Документ содержит некорректные фрагменты.".into());
    }

    let mut tx = pool
        .begin_with("BEGIN IMMEDIATE")
        .await
        .map_err(storage_error)?;
    let exists: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM courses WHERE id = ?")
        .bind(&document.course_id)
        .fetch_one(&mut *tx)
        .await
        .map_err(storage_error)?;
    if exists == 0 {
        return Err("Курс не найден. Открой курс перед импортом.".into());
    }

    // Удаляем и записываем на том же соединении; FTS обновляется триггерами.
    sqlx::query("DELETE FROM document_chunks WHERE document_id IN (SELECT id FROM documents WHERE course_id = ? AND filename = ?)")
        .bind(&document.course_id).bind(&document.filename)
        .execute(&mut *tx).await.map_err(storage_error)?;
    sqlx::query("DELETE FROM documents WHERE course_id = ? AND filename = ?")
        .bind(&document.course_id)
        .bind(&document.filename)
        .execute(&mut *tx)
        .await
        .map_err(storage_error)?;
    sqlx::query("INSERT INTO documents (id, course_id, filename, file_type, total_chunks, created_at) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(&document.document_id).bind(&document.course_id)
        .bind(&document.filename).bind(&document.file_type)
        .bind(document.chunks.len() as i64).bind(&document.created_at)
        .execute(&mut *tx).await.map_err(storage_error)?;

    let total = document.chunks.len();
    notify(ImportProgress {
        stage: "saving",
        completed: 0,
        total,
    });
    for (index, chunk) in document.chunks.iter().enumerate() {
        sqlx::query("INSERT INTO document_chunks (document_id, course_id, page_number, content) VALUES (?, ?, ?, ?)")
            .bind(&document.document_id).bind(&document.course_id)
            .bind(chunk.page_number).bind(&chunk.content)
            .execute(&mut *tx).await.map_err(storage_error)?;
        notify(ImportProgress {
            stage: "saving",
            completed: index + 1,
            total,
        });
    }
    tx.commit().await.map_err(storage_error)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::sqlite::SqlitePoolOptions;

    #[test]
    fn document_replacement_is_atomic_and_fts_is_course_scoped() {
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
            sqlx::query("INSERT INTO courses (id, title, created_at) VALUES ('one', 'One', 'now'), ('two', 'Two', 'now')")
                .execute(&pool).await.unwrap();
            let mut document = PreparedDocument {
                document_id: "old".into(),
                course_id: "one".into(),
                filename: "book.pdf".into(),
                file_type: "pdf".into(),
                created_at: "now".into(),
                chunks: vec![ParsedChunk {
                    content: "производная".into(),
                    page_number: Some(2),
                }],
            };
            write_document(&pool, &document, |_| {}).await.unwrap();
            let hits: Vec<(String, i64)> = sqlx::query_as("SELECT course_id, page_number FROM chunks_fts WHERE chunks_fts MATCH 'производная'")
                .fetch_all(&pool).await.unwrap();
            assert_eq!(hits, vec![("one".into(), 2)]);
            // Одноимённый документ другого курса остаётся отдельным.
            document.document_id = "other".into();
            document.course_id = "two".into();
            write_document(&pool, &document, |_| {}).await.unwrap();
            document.document_id = "new".into();
            document.course_id = "one".into();
            document.chunks[0].content = "интеграл".into();
            write_document(&pool, &document, |_| {}).await.unwrap();
            let old_courses: Vec<String> = sqlx::query_scalar(
                "SELECT course_id FROM chunks_fts WHERE chunks_fts MATCH 'производная'",
            )
            .fetch_all(&pool)
            .await
            .unwrap();
            assert_eq!(old_courses, vec!["two"]);
            // Ошибка после удаления старой версии должна откатить также FTS.
            sqlx::raw_sql("CREATE TRIGGER reject_second_page BEFORE INSERT ON document_chunks WHEN new.page_number = 3 BEGIN SELECT RAISE(ABORT, 'test failure'); END;")
                .execute(&pool).await.unwrap();
            document.document_id = "failed".into();
            document.chunks.push(ParsedChunk {
                content: "ошибка".into(),
                page_number: Some(3),
            });
            assert!(write_document(&pool, &document, |_| {}).await.is_err());
            let ids: Vec<String> = sqlx::query_scalar("SELECT id FROM documents ORDER BY id")
                .fetch_all(&pool)
                .await
                .unwrap();
            assert_eq!(ids, vec!["new", "other"]);
            let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM chunks_fts WHERE chunks_fts MATCH 'интеграл' AND course_id = 'one'")
                .fetch_one(&pool).await.unwrap();
            assert_eq!(count, 1);
            document.chunks[0].page_number = Some(0);
            assert!(write_document(&pool, &document, |_| {}).await.is_err());
        });
    }
}
