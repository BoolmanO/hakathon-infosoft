#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod dropped_documents;
mod learning;
mod llm;
mod migrations;
mod ocr;
mod rag;

use tauri::{DragDropEvent, Manager, WindowEvent};

fn main() {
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
        .plugin(tauri_plugin_sql::Builder::default().build())
        .invoke_handler(tauri::generate_handler![
            migrations::initialize_storage,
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
