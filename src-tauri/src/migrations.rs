use sqlx::error::BoxDynError;
use sqlx::migrate::{Migration, MigrationSource, MigrationType, Migrator};
use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
use sqlx::{SqliteConnection, SqlitePool};
use std::future::Future;
use std::path::Path;
use std::pin::Pin;
use std::time::Duration;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_sql::{DbInstances, DbPool};

const DATABASE: &str = "sqlite:kerno.db";
const DATABASE_FILE: &str = "kerno.db";
const COURSE_PLAN_SQL: &str = include_str!("../migrations/0006_course_plan.sql");

fn migration(version: i64, description: &'static str, sql: &'static str) -> Migration {
    Migration::new(
        version,
        description.into(),
        MigrationType::ReversibleUp,
        sql.into(),
        false,
    )
}

fn course_plan(version: i64) -> Migration {
    migration(version, "store generated course plans in SQLite", COURSE_PLAN_SQL)
}

#[derive(Debug)]
struct EmbeddedMigrations;

impl MigrationSource<'static> for EmbeddedMigrations {
    fn resolve(self) -> Pin<Box<dyn Future<Output = Result<Vec<Migration>, BoxDynError>> + Send>> {
        Box::pin(async {
            Ok(vec![
                migration(
                    1,
                    "initial local storage",
                    include_str!("../migrations/0001_initial.sql"),
                ),
                migration(
                    2,
                    "persist learning progress and FSRS reviews",
                    include_str!("../migrations/0002_learning_progress.sql"),
                ),
                migration(
                    3,
                    "cache generated lesson material",
                    include_str!("../migrations/0003_lesson_material.sql"),
                ),
                migration(
                    4,
                    "share library books across courses",
                    include_str!("../migrations/0004_shared_library.sql"),
                ),
                migration(
                    5,
                    "persist card review ladder",
                    include_str!("../migrations/0005_card_ladder.sql"),
                ),
                course_plan(6),
            ])
        })
    }
}

async fn open_database(path: &Path) -> Result<SqlitePool, BoxDynError> {
    let options = SqliteConnectOptions::new()
        .filename(path)
        .create_if_missing(true);
    let pool = SqlitePoolOptions::new()
        .acquire_timeout(Duration::from_secs(8))
        .connect_with(options)
        .await?;
    let result: Result<(), BoxDynError> = async {
        let mut connection = pool.acquire().await?;
        reconcile_history(&mut connection).await?;
        let migrator = Migrator::new(EmbeddedMigrations).await?;
        migrator.run_direct(&mut *connection).await?;
        Ok(())
    }
    .await;
    if let Err(error) = result {
        pool.close().await;
        return Err(error);
    }
    Ok(pool)
}

#[tauri::command]
pub async fn initialize_storage(
    app: AppHandle,
    databases: State<'_, DbInstances>,
) -> Result<(), String> {
    // Don't preload the SQL plugin: an unreadable DB must not stop the window
    // opening. Publish the pool only after all migrations succeed. Failed
    // attempts leave no cached pool or consumed migration list, so Retry works.
    let mut instances = databases.0.write().await;
    if instances.contains_key(DATABASE) {
        return Ok(());
    }

    let config_dir = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?;
    std::fs::create_dir_all(&config_dir).map_err(|error| error.to_string())?;
    let pool = open_database(&config_dir.join(DATABASE_FILE))
        .await
        .map_err(|error| error.to_string())?;
    instances.insert(DATABASE.to_string(), DbPool::Sqlite(pool));
    Ok(())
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
    use sqlx::Connection;

    fn fixture_dir(name: &str) -> std::path::PathBuf {
        let nonce = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "kerno-storage-{name}-{}-{nonce}",
            std::process::id(),
        ));
        std::fs::create_dir(&dir).unwrap();
        dir
    }

    #[test]
    fn unreadable_database_is_not_replaced_and_can_be_retried() {
        tauri::async_runtime::block_on(async {
            let dir = fixture_dir("unreadable");
            let path = dir.join(DATABASE_FILE);
            let broken = b"Kerno test fixture: not an SQLite database";
            std::fs::write(&path, broken).unwrap();

            for _ in 0..2 {
                assert!(open_database(&path).await.is_err());
                assert_eq!(std::fs::read(&path).unwrap().as_slice(), broken);
            }

            // Only replace the disposable test fixture, never a user's database.
            std::fs::remove_file(&path).unwrap();
            let pool = open_database(&path).await.unwrap();
            let versions: Vec<i64> = sqlx::query_scalar(
                "SELECT version FROM _sqlx_migrations WHERE success ORDER BY version",
            )
            .fetch_all(&pool)
            .await
            .unwrap();
            assert_eq!(versions, vec![1, 2, 3, 4, 5, 6]);
            sqlx::query(
                "INSERT INTO courses (id, title, created_at)
                 VALUES ('course-test', 'Preserve me', '2026-01-01')",
            )
            .execute(&pool)
            .await
            .unwrap();
            pool.close().await;

            let pool = open_database(&path).await.unwrap();
            let title: String =
                sqlx::query_scalar("SELECT title FROM courses WHERE id = 'course-test'")
                    .fetch_one(&pool)
                    .await
                    .unwrap();
            assert_eq!(title, "Preserve me");
            pool.close().await;
            std::fs::remove_dir_all(&dir).unwrap();
        });
    }

    #[test]
    fn retries_migrations_after_a_schema_error() {
        tauri::async_runtime::block_on(async {
            let dir = fixture_dir("migration-retry");
            let path = dir.join(DATABASE_FILE);
            let options = SqliteConnectOptions::new().filename(&path).create_if_missing(true);
            let mut connection = SqliteConnection::connect_with(&options).await.unwrap();
            // The first migration expects to create this table itself.
            sqlx::query("CREATE TABLE settings (legacy_value TEXT)")
                .execute(&mut connection)
                .await
                .unwrap();
            sqlx::query("INSERT INTO settings (legacy_value) VALUES ('preserve me')")
                .execute(&mut connection)
                .await
                .unwrap();
            connection.close().await.unwrap();

            assert!(open_database(&path).await.is_err());
            assert!(open_database(&path).await.is_err());
            let mut connection = SqliteConnection::connect_with(&options).await.unwrap();
            // Fix the conflict in the disposable fixture, then retry the same file.
            sqlx::query("ALTER TABLE settings RENAME TO settings_backup")
                .execute(&mut connection).await.unwrap();
            connection.close().await.unwrap();
            let pool = open_database(&path).await.unwrap();
            let versions: Vec<i64> = sqlx::query_scalar(
                "SELECT version FROM _sqlx_migrations WHERE success ORDER BY version",
            )
            .fetch_all(&pool)
            .await
            .unwrap();
            assert_eq!(versions, vec![1, 2, 3, 4, 5, 6]);
            let legacy_value: String = sqlx::query_scalar("SELECT legacy_value FROM settings_backup")
                .fetch_one(&pool)
                .await
                .unwrap();
            assert_eq!(legacy_value, "preserve me");
            pool.close().await;
            std::fs::remove_dir_all(&dir).unwrap();
        });
    }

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
