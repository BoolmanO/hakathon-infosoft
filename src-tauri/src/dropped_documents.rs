use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{ipc::Response, State, Webview};

#[derive(Default)]
pub struct DroppedDocuments(Mutex<HashSet<PathBuf>>);

impl DroppedDocuments {
    pub fn replace(&self, paths: &[PathBuf]) {
        if let Ok(mut dropped) = self.0.lock() {
            dropped.clear();
            dropped.extend(paths.iter().cloned());
        }
    }
}

#[tauri::command]
pub async fn read_dropped_document(
    webview: Webview,
    documents: State<'_, DroppedDocuments>,
    path: PathBuf,
) -> Result<Response, String> {
    let allowed = webview.label() == "main"
        && documents
            .0
            .lock()
            .map_err(|_| "Не удалось открыть перетащенный файл.")?
            .remove(&path);
    if !allowed {
        return Err("Перетащи файл в базу знаний ещё раз.".into());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let metadata =
            std::fs::metadata(&path).map_err(|_| "Не удалось открыть перетащенный файл.")?;
        if !metadata.is_file() {
            return Err("Перетащи файлы в формате PDF, TXT или Markdown.".into());
        }
        let bytes = std::fs::read(path).map_err(|_| "Не удалось прочитать перетащенный файл.")?;
        Ok(Response::new(bytes))
    })
    .await
    .map_err(|_| "Не удалось прочитать перетащенный файл.")?
}
