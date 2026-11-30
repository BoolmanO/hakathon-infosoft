#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod learning;
mod llm;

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
    ];

    tauri::Builder::default()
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
            llm::llm_chat
        ])
        .run(tauri::generate_context!())
        .expect("failed to start Kerno");
}
