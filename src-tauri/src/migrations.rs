use sqlx::migrate::{Migration, MigrationType};
use sqlx::sqlite::SqliteConnectOptions;
use sqlx::{Connection, SqliteConnection};
use std::path::Path;

pub const COURSE_PLAN_SQL: &str = include_str!("../migrations/0006_course_plan.sql");

fn course_plan(version: i64) -> Migration {
    Migration::new(
        version,
        "store generated course plans in SQLite".into(),
        MigrationType::ReversibleUp,
        COURSE_PLAN_SQL.into(),
        false,
    )
}

pub async fn normalize_course_plan_version(path: &Path) -> Result<(), sqlx::Error> {
    let mut connection =
        SqliteConnection::connect_with(&SqliteConnectOptions::new().filename(path)).await?;
    reconcile_history(&mut connection).await
}

async fn reconcile_history(connection: &mut SqliteConnection) -> Result<(), sqlx::Error> {
    let has_migrations: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_sqlx_migrations')",
    )
    .fetch_one(&mut *connection)
    .await?;
    if !has_migrations {
        return Ok(());
    }

    // Before the merge, both branches assigned version 5 to different SQL. Keep the
    // published card ladder at 5 and move only the already applied, identical plan SQL to 6.
    let plan = course_plan(6);
    sqlx::query(
        "UPDATE _sqlx_migrations SET version = $1 WHERE version = 5 AND success AND checksum = $2",
    )
    .bind(plan.version)
    .bind(plan.checksum.as_ref())
    .execute(&mut *connection)
    .await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use sqlx::migrate::Migrate;

    #[test]
    fn both_version_five_histories_keep_their_applied_sql() {
        tauri::async_runtime::block_on(async {
            let ladder = Migration::new(
                5,
                "persist card review ladder".into(),
                MigrationType::ReversibleUp,
                include_str!("../migrations/0005_card_ladder.sql").into(),
                false,
            );
            for legacy_plan in [true, false] {
                let mut db = SqliteConnection::connect("sqlite::memory:").await.unwrap();
                sqlx::query("CREATE TABLE courses (id TEXT, title TEXT)")
                    .execute(&mut db)
                    .await
                    .unwrap();
                sqlx::query("CREATE TABLE flashcards (id TEXT)")
                    .execute(&mut db)
                    .await
                    .unwrap();
                reconcile_history(&mut db).await.unwrap();
                db.ensure_migrations_table().await.unwrap();

                if legacy_plan {
                    db.apply(&course_plan(5)).await.unwrap();
                    sqlx::query(
                        r#"INSERT INTO courses VALUES ('fixture', 'Test', '{"modules":[]}')"#,
                    )
                    .execute(&mut db)
                    .await
                    .unwrap();
                    reconcile_history(&mut db).await.unwrap();
                    db.apply(&ladder).await.unwrap();
                    let plan: String =
                        sqlx::query_scalar("SELECT plan_json FROM courses WHERE id = 'fixture'")
                            .fetch_one(&mut db)
                            .await
                            .unwrap();
                    assert_eq!(plan, r#"{"modules":[]}"#);
                } else {
                    db.apply(&ladder).await.unwrap();
                    sqlx::query("INSERT INTO flashcards VALUES ('fixture', 2, 1)")
                        .execute(&mut db)
                        .await
                        .unwrap();
                    reconcile_history(&mut db).await.unwrap();
                    db.apply(&course_plan(6)).await.unwrap();
                    let review: (i64, i64) =
                        sqlx::query_as("SELECT level, easy_streak FROM flashcards")
                            .fetch_one(&mut db)
                            .await
                            .unwrap();
                    assert_eq!(review, (2, 1));
                }

                reconcile_history(&mut db).await.unwrap();
                let version_five: Vec<u8> =
                    sqlx::query_scalar("SELECT checksum FROM _sqlx_migrations WHERE version = 5")
                        .fetch_one(&mut db)
                        .await
                        .unwrap();
                let version_six: Vec<u8> =
                    sqlx::query_scalar("SELECT checksum FROM _sqlx_migrations WHERE version = 6")
                        .fetch_one(&mut db)
                        .await
                        .unwrap();
                assert_eq!(version_five, ladder.checksum.as_ref());
                assert_eq!(version_six, course_plan(6).checksum.as_ref());
            }
        });
    }
}
