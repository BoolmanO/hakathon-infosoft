#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dropped_documents;
mod learning;
mod llm;
mod migrations;
mod ocr;
mod rag;

use tauri::{DragDropEvent, Manager, WindowEvent};
use tauri_plugin_sql::{Migration, MigrationKind};

fn main() {
    let migrations = vec![
        Migration {
            version: 1,
            description: "initial local storage",
            sql: include_str!("../migrations/0001_initial.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "persist learning progress and FSRS reviews",
            sql: include_str!("../migrations/0002_learning_progress.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "cache generated lesson material",
            sql: include_str!("../migrations/0003_lesson_material.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "share library books across courses",
            sql: include_str!("../migrations/0004_shared_library.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 5,
            description: "persist card review ladder",
            sql: include_str!("../migrations/0005_card_ladder.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "store generated course plans in SQLite",
            sql: migrations::COURSE_PLAN_SQL,
            kind: MigrationKind::Up,
        },
    ];

    tauri::Builder::default()
        .plugin(
            tauri::plugin::Builder::<_, ()>::new("local-file-navigation")
                .on_navigation(|_, url| url.scheme() != "file")
                .build(),
        )
        .manage(dropped_documents::DroppedDocuments::default())
        .on_window_event(|window, event| {
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                if window.label() == "main" {
                    window
                        .state::<dropped_documents::DroppedDocuments>()
                        .replace(paths);
                }
            }
        })
        .manage(ocr::OcrSessions::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri::plugin::Builder::<_, ()>::new("migration-compatibility")
                .setup(|app, _| {
                    let path = app.path().app_config_dir()?.join("kerno.db");
                    if path.try_exists()? {
                        tauri::async_runtime::block_on(migrations::normalize_course_plan_version(
                            &path,
                        ))?;
                    }
                    Ok(())
                })
                .build(),
        )
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:kerno.db", migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            dropped_documents::read_dropped_document,
            learning::load_learning,
            learning::save_learning,
            learning::material::load_lesson_material,
            learning::material::save_lesson_material,
            learning::material::delete_planned_course,
            learning::exam::load_exam_variant,
            learning::exam::save_exam_variant,
            llm::llm_chat,
            ocr::pdf_ocr_destination,
            ocr::authorize_pdf_ocr,
            ocr::recognize_pdf_page,
            ocr::finish_pdf_ocr,
            rag::replace_rag_document,
            rag::attach_library_books,
            rag::delete_rag_document
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Kerno");
}
