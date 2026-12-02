use serde::{Deserialize, Serialize};
use sqlx::SqlitePool;
use tauri::{ipc::Channel, State};
use tauri_plugin_sql::DbInstances;

const LIBRARY_ID: &str = "kerno-library";

#[tauri::command]
pub async fn attach_library_books(
    databases: State<'_, DbInstances>,
    course_id: String,
    document_ids: Vec<String>,
) -> Result<(), String> {
    let pool = crate::learning::pool(&databases).await?;
    link_books(&pool, &course_id, &document_ids).await
}

async fn link_books(
    pool: &SqlitePool,
    course_id: &str,
    document_ids: &[String],
) -> Result<(), String> {
    let mut tx = pool
        .begin_with("BEGIN IMMEDIATE")
        .await
        .map_err(storage_error)?;
    let has_course: bool = sqlx::query_scalar("SELECT EXISTS(SELECT 1 FROM courses WHERE id = ?)")
        .bind(course_id)
        .fetch_one(&mut *tx)
        .await
        .map_err(storage_error)?;
    if !has_course || course_id == LIBRARY_ID {
        return Err("Курс не найден.".into());
    }

    for id in document_ids {
        // Документ может лежать как в общей библиотеке, так и в другом курсе:
        // при создании курса человек выбирает из всех имеющихся лекций.
        let exists: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM documents WHERE id = ?)",
        )
        .bind(id)
        .fetch_one(&mut *tx)
        .await
        .map_err(storage_error)?;
        if !exists {
            return Err("Выбранный документ не найден в базе знаний.".into());
        }
        sqlx::query("INSERT INTO course_documents (course_id, document_id) VALUES (?, ?) ON CONFLICT DO NOTHING")
            .bind(course_id).bind(id).execute(&mut *tx).await.map_err(storage_error)?;
    }
    tx.commit().await.map_err(storage_error)?;
    Ok(())
}

#[tauri::command]
pub async fn delete_rag_document(
    databases: State<'_, DbInstances>,
    document_id: String,
) -> Result<(), String> {
    let pool = crate::learning::pool(&databases).await?;
    delete_document(&pool, &document_id).await
}

async fn delete_document(pool: &SqlitePool, document_id: &str) -> Result<(), String> {
    let mut tx = pool.begin().await.map_err(storage_error)?;

    // Связи с курсами убираем первыми, затем фрагменты (триггеры чистят FTS),
    // и в конце саму запись документа.
    sqlx::query("DELETE FROM course_documents WHERE document_id = ?")
        .bind(document_id)
        .execute(&mut *tx)
        .await
        .map_err(storage_error)?;
    sqlx::query("DELETE FROM document_chunks WHERE document_id = ?")
        .bind(document_id)
        .execute(&mut *tx)
        .await
        .map_err(storage_error)?;
    let removed = sqlx::query("DELETE FROM documents WHERE id = ?")
        .bind(document_id)
        .execute(&mut *tx)
        .await
        .map_err(storage_error)?
        .rows_affected();

    if removed == 0 {
        return Err("Документ не найден — возможно, его уже удалили.".into());
    }

    tx.commit().await.map_err(storage_error)?;
    Ok(())
}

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

    // У общей книги постоянный идентификатор: курсы могут на неё ссылаться.
    if document.course_id == LIBRARY_ID {
        let duplicate: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM documents WHERE course_id = ? AND filename = ?)",
        )
        .bind(&document.course_id)
        .bind(&document.filename)
        .fetch_one(&mut *tx)
        .await
        .map_err(storage_error)?;
        if duplicate {
            return Err(format!(
                "В библиотеке уже есть файл «{}».",
                document.filename
            ));
        }
    } else {
        // При повторном импорте старой привязанной книги отвязываем её только от этого курса.
        sqlx::query("DELETE FROM course_documents WHERE course_id = ? AND document_id IN (SELECT id FROM documents WHERE course_id = ? AND filename = ?)")
        .bind(&document.course_id).bind(LIBRARY_ID).bind(&document.filename)
        .execute(&mut *tx).await.map_err(storage_error)?;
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
    }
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
    fn a_library_book_can_be_linked_to_multiple_courses() {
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
            sqlx::raw_sql(
                "INSERT INTO courses (id, title, created_at) VALUES ('one', 'One', 'now'), ('two', 'Two', 'now');
                 INSERT INTO documents (id, course_id, filename, file_type, total_chunks, created_at)
                 VALUES ('book', 'one', 'book.txt', 'txt', 1, 'now');
                 INSERT INTO document_chunks (document_id, course_id, content) VALUES ('book', 'one', 'Рекурсия');",
            ).execute(&pool).await.unwrap();
            sqlx::raw_sql(include_str!("../migrations/0004_shared_library.sql"))
                .execute(&pool)
                .await
                .unwrap();
            let owner: String =
                sqlx::query_scalar("SELECT course_id FROM documents WHERE id = 'book'")
                    .fetch_one(&pool)
                    .await
                    .unwrap();
            assert_eq!(owner, LIBRARY_ID);
            assert!(link_books(&pool, "two", &["book".into(), "missing".into()])
                .await
                .is_err());
            let links: i64 = sqlx::query_scalar(
                "SELECT COUNT(*) FROM course_documents WHERE document_id = 'book'",
            )
            .fetch_one(&pool)
            .await
            .unwrap();
            assert_eq!(
                links, 1,
                "migration preserves the old link and a failed request adds none"
            );
            link_books(&pool, "two", &["book".into(), "book".into()])
                .await
                .unwrap();
            sqlx::query("DELETE FROM courses WHERE id = 'one'")
                .execute(&pool)
                .await
                .unwrap();
            let hits: i64 = sqlx::query_scalar(
                "SELECT COUNT(*) FROM chunks_fts JOIN course_documents cd ON cd.document_id = chunks_fts.document_id
                 WHERE chunks_fts MATCH 'рекурсия' AND cd.course_id = 'two'",
            ).fetch_one(&pool).await.unwrap();
            assert_eq!(
                hits, 1,
                "one indexed copy survives deletion of the original course"
            );
        });
    }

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
            sqlx::raw_sql(include_str!("../migrations/0004_shared_library.sql"))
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
