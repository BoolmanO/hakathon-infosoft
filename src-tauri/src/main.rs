#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod learning;
mod llm;
mod ocr;
mod rag;

use tauri_plugin_sql::{Migration, MigrationKind};

#[tauri::command]
fn greet() -> &'static str {
    "Rust отвечает."
}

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
    ];

    tauri::Builder::default()
        .manage(ocr::OcrSessions::default())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations("sqlite:kerno.db", migrations)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            greet,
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
